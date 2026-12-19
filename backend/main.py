from fastapi import FastAPI,HTTPException,Depends,File,Form,UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse,Response
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel,Field,ValidationError
import asyncio,json,logging,os,time,uvicorn
from collections import defaultdict,deque
from db import users_collection,files_collection,load_file,show_files,delete_file,file_name,save_file
from urllib.parse import quote
from doc_agent import MIME
from general import Message,orchestrate,read_file_content,DEFAULT_MODELS,installed_models,norm_model,summarize_conversation,summarize_memo
from doc_agent import build_document,detect_format
from tool_router import run_command
from memo_search import search_memos
from security import Token,UserSignup,authenticate_user,create_access_token,get_password_hash,get_current_active_user,User
from datetime import timedelta
from typing import List,Annotated
from dotenv import load_dotenv
from uuid import uuid4
from pathlib import Path

load_dotenv()
logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

configured_origins = os.getenv("ALLOWED_ORIGINS") or os.getenv("FRONTEND_URL") or os.getenv(
    "frontend_url", "https://cb-x.onrender.com"
)
origins = list({
    "http://localhost:5173",
    "https://cb-x.onrender.com",
    *[u.strip().rstrip("/") for u in configured_origins.split(",") if u.strip()],
})

ACCESS_TOKEN_EXPIRE_MINUTES=int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES"))
app=FastAPI(title="Orch-7 API",version="0.0.1")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,          # exact origin, no trailing slash, no path
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],            # needed for Authorization (JWT) and Content-Type
    expose_headers=["*"],
)

class ChatRequest(BaseModel):
    message:str=Field(...,min_length=1)
    history:List[Message]=[]

class ChatSession(BaseModel):
    id:str
    title:str
    messages:List[Message]=Field(default_factory=list)
    turns_used:int|None=Field(default=None,ge=0)

class ChatsUpdate(BaseModel):
    chats:List[ChatSession]

class ChatSummaryRequest(BaseModel):
    messages:List[Message]=Field(...,min_length=1,max_length=512)

class MemoRequest(BaseModel):
    messages:List[Message]=Field(...,min_length=1,max_length=512)

class MemoSearchRequest(BaseModel):
    query:str=Field(...,min_length=1,max_length=2000)

class MemoContentRequest(BaseModel):
    content:str=Field(...,min_length=1,max_length=40000)

class DocumentRequest(BaseModel):
    message:str=Field(...,min_length=1)
    markdown:str=Field(...,min_length=1)

@app.get("/")
async def root():
    return {"message":"orch-7 is running!"}

@app.get("/models")
async def get_models():
    return {"models":[{"role":role,"model":model} for role,model in DEFAULT_MODELS.items()]}

@app.post("/auth/login")
async def login(form_data:Annotated[OAuth2PasswordRequestForm,Depends()])->Token:
    user=authenticate_user(form_data.username,form_data.password)
    if not user: raise HTTPException(401,"Incorrect username or password")
    token=create_access_token(data={"sub":user.username},expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    return Token(access_token=token,token_type="bearer")

@app.post("/auth/signup")
async def signup(user:UserSignup)->Token:
    if users_collection.find_one({"username":user.username}): raise HTTPException(400,"Username already exists")
    users_collection.insert_one({"username":user.username,"full_name":user.full_name,"email":user.email,"hashed_password":get_password_hash(user.password),"disabled":False,"tutorial_done":False})
    return Token(access_token=create_access_token(data={"sub":user.username},expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)),token_type="bearer")

class ProfileUpdate(BaseModel):
    full_name:str|None=None
    nickname:str|None=None
    instructions:str|None=None
    system_prompt:str|None=None

@app.put("/me")
async def update_me(data:ProfileUpdate,current_user:Annotated[User,Depends(get_current_active_user)]):
    users_collection.update_one({"username":current_user.username},{"$set":{"full_name":data.full_name,"nickname":data.nickname,"instructions":data.instructions,"system_prompt":data.system_prompt}})
    return {"message":"Profile updated"}

@app.get("/me")
async def get_me(current_user:Annotated[User,Depends(get_current_active_user)]):
    user=users_collection.find_one({"username":current_user.username})
    return {"username":user["username"],"full_name":user.get("full_name",""),"email":user.get("email",""),"nickname":user.get("nickname",""),"instructions":user.get("instructions",""),"system_prompt":user.get("system_prompt",""),"tutorial_done":bool(user.get("tutorial_done",False))}

MAX_ATTACHMENT_SIZE=10*1024*1024
MAX_ATTACHMENT_COUNT=5
IMAGE_EXTENSIONS={".jpg",".jpeg",".png",".webp",".gif",".bmp"}
DOCUMENT_EXTENSIONS={".pdf",".docx",".txt",".md",".py",".js",".json",".csv",".html",".css"}
MAX_DOCUMENT_CHARS=50000

@app.post("/chat")
async def chat(message:str=Form(...),history:str=Form("[]"),files:List[UploadFile]=File(default=[]),current_user:User=Depends(get_current_active_user)):
    if not message.strip() and not files: raise HTTPException(422,"Enter a message or attach a file.")
    if len(files)>MAX_ATTACHMENT_COUNT: raise HTTPException(413,f"Attach no more than {MAX_ATTACHMENT_COUNT} files.")
    try:
        history_data=json.loads(history)
        history_messages=[Message.model_validate(item) for item in history_data]
    except (json.JSONDecodeError,TypeError,ValidationError) as error:
        raise HTTPException(400,"Invalid chat history.") from error

    logger.info("POST /chat accepted (message_chars=%d, history_messages=%d, attachments=%d)",
                len(message), len(history_messages), len(files))
    image_data=[]
    document_parts=[]
    for upload in files:
        filename=upload.filename or "attachment"
        extension=os.path.splitext(filename)[1].lower()
        if extension not in IMAGE_EXTENSIONS|DOCUMENT_EXTENSIONS: raise HTTPException(415,f"Unsupported file type: {filename}")
        content=await upload.read(MAX_ATTACHMENT_SIZE+1)
        if len(content)>MAX_ATTACHMENT_SIZE: raise HTTPException(413,f"{filename} exceeds the 10 MB file limit.")
        if extension in IMAGE_EXTENSIONS: image_data.append(content)
        else:
            try: extracted=read_file_content(filename,content)
            except (UnicodeDecodeError,ValueError) as error: raise HTTPException(422,f"Could not read {filename}: {error}") from error
            remaining_chars=max(MAX_DOCUMENT_CHARS-sum(len(part) for part in document_parts),0)
            document_parts.append(f"--- {filename} ---\n{extracted[:remaining_chars]}")
        logger.info("Chat attachment processed (extension=%s, bytes=%d)", extension, len(content))

    file_context="\n\n".join(document_parts) or None
    prompt=message.strip() or "Analyze the attached file(s)."
    user_doc=users_collection.find_one({"username":current_user.username},{"models":1,"model_keys":1}) or {}
    return StreamingResponse(orchestrate(prompt,history_messages,image_data or None,file_context,current_user.system_prompt,current_user.username,user_doc.get("models") or None,user_doc.get("model_keys") or None),media_type="text/event-stream")

class CommandRequest(BaseModel):
    text:str=Field(...,min_length=1,max_length=500)

tool_requests=defaultdict(deque)

@app.post("/tools/command")
async def tool_command(data:CommandRequest,current_user:Annotated[User,Depends(get_current_active_user)]):
    now,recent=time.monotonic(),tool_requests[current_user.username]
    while recent and now-recent[0]>=60: recent.popleft()
    if len(recent)>=20: raise HTTPException(429,"Too many tool calls, slow down.")
    recent.append(now)
    return {"command":await run_command(data.text)}

@app.post("/documents")
async def create_document(data:DocumentRequest,current_user:Annotated[User,Depends(get_current_active_user)]):
    fmt=detect_format(data.message)
    if not fmt:
        return {"file":None}
    name,content=await asyncio.to_thread(build_document,fmt,data.markdown)
    file_id=await asyncio.to_thread(save_file,name,content,current_user.username)
    if not file_id:
        logger.error("Document generated but not saved (format=%s, filename=%s): file limit reached", fmt, name)
        raise HTTPException(400,"File limit reached. Delete some files in Collection and try again.")
    logger.info("Document saved (format=%s, filename=%s, bytes=%d)", fmt, name, len(content))
    return {"file":{"name":name,"url":f"/files/{file_id}","format":fmt}}

@app.get("/history")
async def get_history(current_user:Annotated[User,Depends(get_current_active_user)]):
    user=users_collection.find_one({"username":current_user.username})
    return {"history":user.get("history",[])}

@app.post("/history")
async def save_history(data:dict,current_user:Annotated[User,Depends(get_current_active_user)]):
    users_collection.update_one({"username":current_user.username},{"$set":{"history":data["history"]}})
    return {"message":"History saved"}

@app.get("/chats")
async def get_chats(current_user:Annotated[User,Depends(get_current_active_user)]):
    user=users_collection.find_one({"username":current_user.username})
    chats=user.get("chats")
    tutorial_done=bool(user.get("tutorial_done",False))
    if chats is not None: return {"chats":chats,"tutorial_done":tutorial_done}
    legacy_history=user.get("history",[])
    chats=[]
    if legacy_history:
        first_prompt=next((message["content"] for message in legacy_history if message.get("role")=="user"),"Imported chat")
        chats=[{"id":str(uuid4()),"title":first_prompt[:60],"messages":legacy_history}]
        users_collection.update_one({"username":current_user.username},{"$set":{"chats":chats}})
    return {"chats":chats,"tutorial_done":tutorial_done}

@app.post("/me/tutorial")
async def complete_tutorial(current_user:Annotated[User,Depends(get_current_active_user)]):
    users_collection.update_one({"username":current_user.username},{"$set":{"tutorial_done":True}})
    return {"tutorial_done":True}

@app.post("/chats")
async def save_chats(data:ChatsUpdate,current_user:Annotated[User,Depends(get_current_active_user)]):
    users_collection.update_one({"username":current_user.username},{"$set":{"chats":[chat.model_dump(exclude_none=True) for chat in data.chats]}})
    return {"message":"Chats saved"}

@app.post("/chats/summarize")
async def summarize_chat(data:ChatSummaryRequest,current_user:Annotated[User,Depends(get_current_active_user)]):
    user_doc=users_collection.find_one({"username":current_user.username},{"models":1,"model_keys":1}) or {}
    try:
        summary=await summarize_conversation(data.messages,user_doc.get("models") or None,user_doc.get("model_keys") or None)
    except ValueError as error:
        raise HTTPException(503,str(error)) from error
    return {"summary":summary}

MAX_USER_MEMOS=50

def store_user_memo(username:str,content:str):
    memo={"id":str(uuid4()),"content":content.strip(),"created":int(time.time()*1000)}
    users_collection.update_one(
        {"username":username},
        {"$push":{"memos":{"$each":[memo],"$slice":-MAX_USER_MEMOS}}},
    )
    return memo

@app.get("/me/memos")
async def get_memos(current_user:Annotated[User,Depends(get_current_active_user)]):
    user=users_collection.find_one({"username":current_user.username},{"memos":1}) or {}
    return {"memos":user.get("memos",[])}

@app.post("/me/memos/search")
async def find_memo_passages(data:MemoSearchRequest,current_user:Annotated[User,Depends(get_current_active_user)]):
    user=users_collection.find_one({"username":current_user.username},{"memos":1}) or {}
    matches=search_memos(user.get("memos",[]),data.query)
    return {"matches":matches}

@app.post("/me/memos")
async def create_memo(data:MemoRequest,current_user:Annotated[User,Depends(get_current_active_user)]):
    user_doc=users_collection.find_one({"username":current_user.username},{"models":1,"model_keys":1}) or {}
    try:
        summary=await summarize_memo(data.messages,user_doc.get("models") or None,user_doc.get("model_keys") or None)
    except ValueError as error:
        raise HTTPException(503,str(error)) from error
    memo=store_user_memo(current_user.username,summary)
    return {"memo":memo,"limit":MAX_USER_MEMOS,"source":"server"}

@app.post("/me/memos/save")
async def save_memo_content(data:MemoContentRequest,current_user:Annotated[User,Depends(get_current_active_user)]):
    memo=store_user_memo(current_user.username,data.content)
    return {"memo":memo,"limit":MAX_USER_MEMOS,"source":"local"}

@app.delete("/me/memos/{memo_id}")
async def delete_memo(memo_id:str,current_user:Annotated[User,Depends(get_current_active_user)]):
    result=users_collection.update_one({"username":current_user.username},{"$pull":{"memos":{"id":memo_id}}})
    if result.modified_count == 0:
        raise HTTPException(404,"Memo not found")
    return {"message":"Memo deleted"}

@app.get("/files")
async def show_user_files(current_user:Annotated[User,Depends(get_current_active_user)]):
    docs=await asyncio.to_thread(show_files,current_user.username)
    return {"files":[{"id":d["_id"],"name":d["name"],"size":d.get("size",0),"created":d["created"].isoformat()+"Z"} for d in docs]}

@app.get("/files/{file_id}")
async def download(file_id:str,current_user:Annotated[User,Depends(get_current_active_user)]):
    data=await asyncio.to_thread(load_file,file_id,current_user.username)
    if data is None: raise HTTPException(404,"File not found")
    name=await asyncio.to_thread(file_name,file_id,current_user.username) or file_id
    ext=name.rsplit(".",1)[-1].lower()
    return Response(data,media_type=MIME.get(ext,"application/octet-stream"),headers={"Content-Disposition":f"attachment; filename*=UTF-8''{quote(name)}"})

@app.delete("/files/{file_id}")
async def delete_user_file(file_id:str,current_user:Annotated[User,Depends(get_current_active_user)]):
    if not delete_file(file_id,current_user.username): raise HTTPException(404,"File not found")
    return {"message":"File deleted"}

@app.delete("/me")
async def delete_me(current_user:Annotated[User,Depends(get_current_active_user)]):
    files_collection.delete_many({"owner":current_user.username})
    users_collection.delete_one({"username":current_user.username})
    return {"message":"Account deleted"}

class ModelsUpdate(BaseModel):
    models:dict[str,str]
    keys:dict[str,dict[str,str]|str|None]=Field(default_factory=dict)
    common_key:str|None=None
    common_provider:str="openai"

@app.get("/models/installed")
async def list_installed(current_user:Annotated[User,Depends(get_current_active_user)]):
    try: return {"models":sorted(await installed_models())}
    except ConnectionError: raise HTTPException(503,"Can't reach Ollama. Start it with `ollama serve`.")

@app.get("/me/models")
async def get_my_models(current_user:Annotated[User,Depends(get_current_active_user)]):
    user=users_collection.find_one({"username":current_user.username},{"models":1,"model_keys":1}) or {}
    custom=user.get("models",{})
    keys=user.get("model_keys",{})
    def config(role):
        value=keys.get(role,"")
        return value if isinstance(value,dict) else {"key":value,"provider":"openai"}
    common=config("common")
    return {"models":[{"role":r,"model":custom.get(r) or d or "","default":d or "","custom":bool(custom.get(r)),"key":config(r).get("key",""),"provider":config(r).get("provider","openai"),"api":bool(config(r).get("key") or common.get("key"))} for r,d in DEFAULT_MODELS.items()],"common_key":common.get("key",""),"common_provider":common.get("provider","openai")}

@app.put("/me/models")
async def set_my_models(data:ModelsUpdate,current_user:Annotated[User,Depends(get_current_active_user)]):
    bad=[r for r in data.models if r not in DEFAULT_MODELS]
    if bad: raise HTTPException(400,f"Unknown role: {bad[0]}")
    clean_keys={}
    for role,value in data.keys.items():
        if role not in DEFAULT_MODELS or not value:
            continue
        if isinstance(value,str):
            if value.strip(): clean_keys[role]={"key":value.strip(),"provider":"openai"}
        elif value.get("key","").strip():
            clean_keys[role]={"key":value["key"].strip(),"provider":value.get("provider","openai")}
    if data.common_key and data.common_key.strip():
        clean_keys["common"]={"key":data.common_key.strip(),"provider":data.common_provider}
    clean={r:(m.strip() if clean_keys.get(r) or clean_keys.get("common") else norm_model(m)) for r,m in data.models.items() if m.strip()}
    local_models={m for r,m in clean.items() if not clean_keys.get(r) and not clean_keys.get("common")}
    if local_models:
        try: have=await installed_models()
        except ConnectionError: raise HTTPException(503,"Can't reach Ollama. Start it with `ollama serve`.")
        missing=sorted(local_models-have)
        if missing: raise HTTPException(400,f"Not installed: {', '.join(missing)}. Please download all the models you want to use first (ollama pull <name>).")
    users_collection.update_one({"username":current_user.username},{"$set":{"models":clean,"model_keys":clean_keys}})
    return await get_my_models(current_user)

if __name__=="__main__":
    uvicorn.run("main:app",host="0.0.0.0",port=8000,reload=True)
