const patterns = {
  shell: /(?<string>'[^']*'|"(?:\\[\s\S]|[^"\\])*")|(?<comment>(?<!\S)#[^\n]*)|(?<variable>\$\{[A-Za-z_]\w*\}|\$[A-Za-z_]\w*|\b[A-Za-z_]\w*(?==))|(?<option>(?<!\S)--?[\w-]+)|(?<command>\b(?:curl|xh|jq|openssl|printf|read|tr|GET|POST)\b)|(?<operator>\$\(|[|&=])|(?<number>\b\d+\b)/g,
  json: /(?<key>"(?:\\.|[^"\\])*"(?=\s*:))|(?<string>"(?:\\.|[^"\\])*")|(?<number>-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(?<command>\b(?:true|false|null)\b)/g,
  http: /(?<command>^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|HTTP\/\d+(?:\.\d+)?)(?=\s))|(?<key>^[A-Za-z][\w-]*(?=:)|(?:^|(?<=[?&]))[\w-]+(?==))|(?<string>https?:\/\/[^\s?&]+)|(?<option>\b(?:Basic|Bearer)\b)|(?<number>(?<=^HTTP\/\d\.\d )\d{3})/gm,
};
const shellVariables = /(?<variable>(?<!\\)\$\{[A-Za-z_]\w*\}|(?<!\\)\$[A-Za-z_]\w*)/g;

function appendTokens(container, source, pattern, language) {
  let offset = 0;
  for (const match of source.matchAll(pattern)) {
    const value = match[0];
    const kind = Object.keys(match.groups).find((key) => match.groups[key] !== undefined);
    const span = document.createElement("span");
    span.className = `syntax-${kind}`;
    if (language === "shell" && kind === "string" && value.startsWith('"')) {
      appendTokens(span, value, shellVariables, "variable");
    } else {
      span.textContent = value;
    }
    container.append(source.slice(offset, match.index), span);
    offset = match.index + value.length;
  }
  container.append(source.slice(offset));
}

export function colorCode(code, source = code.textContent) {
  const language = code.dataset.syntax;
  const pattern = patterns[language];
  if (!pattern || !source) {
    code.textContent = source;
    return;
  }
  const fragment = document.createDocumentFragment();
  appendTokens(fragment, source, pattern, language);
  code.replaceChildren(fragment);
}
