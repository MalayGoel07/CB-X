const pick = (text, lang) => text.match(new RegExp("```(?:" + lang + ")[^\\n]*\\n([\\s\\S]*?)```", "i"))?.[1] ?? "";

export default function Preview({ answer, className = "h-96" }) {
  const html = pick(answer, "html");
  if (!html) return null;

  // functions here, so "$" in the code isn't treated specially
  const style = `<style>${pick(answer, "css")}</style>`;
  const script = `<script>${pick(answer, "js|javascript")}</script>`;
  let page = html.includes("</head>") ? html.replace("</head>", () => style + "</head>") : style + html;
  page = page.includes("</body>") ? page.replace("</body>", () => script + "</body>") : page + script;

  return <iframe title="preview" sandbox="allow-scripts" srcDoc={page} className={`w-full bg-white ${className}`} />;
}