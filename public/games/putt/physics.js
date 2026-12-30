/* Fixed-step planar rolling with actual rounded walls. The preview uses the same
   integrator, including friction, angled bumper normals and the cup's lip. */
const Putting = (() => {
  const radius = .195, drag = 5.7, maximum = 15.4, step = 1 / 180
  function boundaries(course) {
    const lines = []
    function edge(x, y, bx, by, r, spring) {
      const dx = bx - x, dy = by - y, gap = radius + r
      lines.push({ x, y, dx, dy, inv: 1 / (dx * dx + dy * dy || 1), gap, spring,
        left: Math.min(x, bx) - gap, right: Math.max(x, bx) + gap,
        top: Math.max(y, by) + gap, bottom: Math.min(y, by) - gap })
    }
    const outline = course.poly
    for (let i = 0; i < outline.length; i++) {
      edge(...outline[i], ...outline[(i + 1) % outline.length], 0, .84)
    }
    for (const [x, y, r, type] of course.beds) edge(x, y, x, y, r, type === 'buoy' ? .98 : .8)
    for (const bar of course.bars) edge(...bar, .88)
    return { cup: course.cup, lines }
  }
  function shoot(x, y, angle, distance) {
    const speed = Math.sqrt(2 * drag * distance)
    return {x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      speed, bounces: 0, sunk: false, distance: 0, impact: 0 }
  }
  function advance(table, b) {
    if (b.sunk || !b.speed) return
    const v = b.speed
    const elapsed = Math.min(step, v / drag)
    const change = elapsed * drag / v
    b.distance += elapsed * v * (1 - .5 * change)
    b.x += b.vx * elapsed * (1 - .5 * change)
    b.y += b.vy * elapsed * (1 - .5 * change)
    b.vx *= 1 - change
    b.vy *= 1 - change
    b.impact = 0
    // Substeps limit max displacement to .074 m. A ball cannot skip a wall.
    for (const line of table.lines) {
      if (b.x < line.left || b.x > line.right || b.y < line.bottom || b.y > line.top) continue
      const rx = b.x - line.x, ry = b.y - line.y
      const t = Math.max(0, Math.min(1, (rx * line.dx + ry * line.dy) * line.inv))
      let nx = rx - line.dx * t, ny = ry - line.dy * t
      const d2 = nx * nx + ny * ny
      if (d2 >= line.gap * line.gap || d2 < 1e-14) continue
      const d = Math.sqrt(d2)
      nx /= d; ny /= d
      b.x += nx * (line.gap - d + .0002)
      b.y += ny * (line.gap - d + .0002)
      const dot = b.vx * nx + b.vy * ny
      if (dot < 0) {
        b.vx = b.vx * .985 - (.985 + line.spring) * nx * dot
        b.vy = b.vy * .985 - (.985 + line.spring) * ny * dot
        if (dot < -.28) {
          b.impact = Math.max(b.impact, -dot)
          b.bounces++
        }
      }
    }
    const dx = table.cup[0] - b.x, dy = table.cup[1] - b.y
    const d2 = dx * dx + dy * dy
    const capture = .333 - .012 * Math.min(11, v)
    if (d2 <= capture * capture) {
      b.sunk = true
      b.vx = b.vy = 0
    } else if (d2 < .43 && v < 4.5) {
      const pull = (1 - d2 / .43) * 17 * elapsed
      b.vx += dx * pull
      b.vy += dy * pull
    }
    b.speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy)
    if (b.speed < .036) b.speed = b.vx = b.vy = 0
  }
  function predict(table, b, angle, distance) {
    const ghost = shoot(b.x, b.y, angle, distance), dots = [], banks = []
    let next = .39
    for (let frame = 0; frame < 500 && ghost.speed; frame++) {
      advance(table, ghost)
      if (ghost.distance >= next) {
        dots.push([ghost.x, ghost.y])
        next += .205
      }
      if (ghost.impact > 1) banks.push([ghost.x, ghost.y])
    }
    return {dots, banks, x: ghost.x, y: ghost.y, sunk: ghost.sunk}
  }
  return {radius, step, maximum, boundaries, shoot, advance, predict}
})()

// Share the same collision model between the game frame and the match rules.
globalThis.PocketPuttPhysics = Putting
