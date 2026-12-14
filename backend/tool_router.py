import logging, os

from mcp import Client

from mcp_server import mcp

logger = logging.getLogger(__name__)

# command -> (MCP tool, answer directly without a model?)
COMMANDS = {"/calc": ("calculate", True), "/time": ("current_time", True)}
USAGE = {"/calc": "Usage: /calc (2400*0.85)*1.05"}


async def call_tool(name: str, query: str) -> tuple[bool, str]:
    try:
        async with Client(mcp) as client:
            result = await client.call_tool(name, {"query": query})
        text = "\n".join(c.text for c in result.content if c.type == "text")
        return not result.is_error, text[:4000]
    except Exception as e:
        logger.warning("Tool %s failed: %s", name, e)
        return False, str(e)


async def run_command(message: str) -> dict | None:
    """None means this is a normal chat message."""
    head, *rest = message.strip().split(maxsplit=1) or [""]
    command = head.lower()
    if command not in COMMANDS:
        return None
    tool, direct = COMMANDS[command]
    query = rest[0].strip() if rest else ""
    if not query and command == "/time":
        query = os.getenv("DEFAULT_TZ", "Asia/Kolkata")
    if not query:
        return {"tool": tool, "query": "", "output": USAGE[command], "direct": True}
    ok, output = await call_tool(tool, query)
    # a failed tool is reported as is, so a model never guesses the result
    return {"tool": tool, "query": query, "output": output, "direct": direct or not ok}
