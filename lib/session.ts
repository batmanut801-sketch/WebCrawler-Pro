export interface ParsedHeaders {
  headers: Record<string, string>;
  invalidLines: string[];
}

export const parseCustomHeaders = (value: string): ParsedHeaders => {
  const headers: Record<string, string> = {};
  const invalidLines: string[] = [];
  value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => {
    const separator = line.indexOf(":");
    if (separator <= 0) {
      invalidLines.push(line);
      return;
    }
    const name = line.slice(0, separator).trim();
    const headerValue = line.slice(separator + 1).trim();
    if (!name || !headerValue) {
      invalidLines.push(line);
      return;
    }
    headers[name] = headerValue;
  });
  return { headers, invalidLines };
};

export const formatCustomHeaders = (headers: Record<string, string> | undefined): string => Object.entries(headers ?? {}).map(([name, value]) => `${name}: ${value}`).join("\n");
