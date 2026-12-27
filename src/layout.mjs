export function solve(font, original, matrix, gid, code, vertical, report) {
  const id = font.encodeCharacter(code)
  const width = original.advanceGlyph(gid)
  const target = id && font.advanceGlyph(id)
  if (vertical || !target || width <= 0 || code === 0xfffd || code < 32) {
    report.kept++
    if (!id && !report.missing.includes(code)) report.missing.push(code)
    return [original, matrix, gid]
  }
  report.changed++
  const scale = width / target
  return [font, [matrix[0]*scale, matrix[1]*scale, ...matrix.slice(2)], id]
}
