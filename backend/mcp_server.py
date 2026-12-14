import ast, operator
from datetime import datetime
from zoneinfo import ZoneInfo

from mcp.server import MCPServer

mcp = MCPServer("cbx-tools")

OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv,
       ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod, ast.Pow: operator.pow, ast.USub: operator.neg}


def _eval(node):
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        return node.value
    if isinstance(node, ast.UnaryOp) and type(node.op) in OPS:
        return OPS[type(node.op)](_eval(node.operand))
    if isinstance(node, ast.BinOp) and type(node.op) in OPS:
        a, b = _eval(node.left), _eval(node.right)
        if isinstance(node.op, ast.Pow) and (abs(a) > 10**6 or abs(b) > 100):
            raise ValueError("power too large")
        return OPS[type(node.op)](a, b)
    raise ValueError("only plain arithmetic is allowed")


@mcp.tool()
def calculate(query: str) -> str:
    """Exact arithmetic. query is an expression such as (2400*0.85)*1.05"""
    return f"{query} = {_eval(ast.parse(query, mode='eval').body)}"


@mcp.tool()
def current_time(query: str) -> str:
    """Current date and time. query is an IANA timezone such as Asia/Kolkata"""
    return datetime.now(ZoneInfo(query.strip())).strftime("%A, %d %B %Y, %H:%M %Z")
