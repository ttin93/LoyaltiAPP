/** Ključ ali certifikat iz okolja: kot PEM (tudi z zapisanimi \n) ali PEM, zakodiran z base64. */
export function pem(raw: string | undefined): string | null {
  const v = raw?.trim().replace(/^["']|["']$/g, "");
  if (!v) return null;
  const text = v.includes("-----BEGIN") ? v.replace(/\\n/g, "\n") : Buffer.from(v, "base64").toString("utf8");
  return text.includes("-----BEGIN") ? text.trim() + "\n" : null;
}
