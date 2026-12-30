// Match play. Both players take one stroke before the hole is decided.
// The second putter can still halve the hole after the first sinks a putt.
import './courses.js'
import './physics.js'

const courses = globalThis.PocketPuttCourses
const physics = globalThis.PocketPuttPhysics
const tables = courses.map(physics.boundaries)

function teeOff(holes, hole, side) {
  const course = courses[holes[hole]]
  const [x, y] = course.tee
  const offset = side * .32
  return {
    hole, side, limit: course.par + 3, strokes: [0, 0],
    balls: [{x: x + offset, y, sunk: false}, {x: x - offset, y, sunk: false}],
  }
}

export function start(seed) {
  // Sample without replacement. Skip the straight tutorial green.
  const pool = [1, 2, 3, 4, 5, 6, 7, 8]
  const holes = []
  let n = seed >>> 0
  while (holes.length < 3) {
    const length = pool.length
    holes.push(pool.splice(n % length, 1)[0])
    n = Math.floor(n / length)
  }
  // Split the tee to give each player a different line. Swap sides each hole.
  const state = {holes, ...teeOff(holes, 0, n % 2 ? 1 : -1), points: [0, 0], last: null, turn: 1}
  return {state, turn: 1, winner: null}
}

function holeResult(course, balls, capped) {
  if (balls[0].sunk && balls[1].sunk) return 0
  if (balls[0].sunk) return 1
  if (balls[1].sunk) return 2
  if (!capped) return null
  // At the limit, compare distances to the cup to the nearest centimetre.
  const distance = b => Math.round(100 * Math.hypot(b.x - course.cup[0], b.y - course.cup[1]))
  const difference = distance(balls[0]) - distance(balls[1])
  return difference === 0 ? 0 : difference < 0 ? 1 : 2
}

export function play(state, seat, move) {
  if ((seat !== 1 && seat !== 2) || seat !== state?.turn ||
      !move || typeof move !== 'object' || Array.isArray(move) ||
      Object.keys(move).length !== 2 || !Object.hasOwn(move, 'angle') || !Object.hasOwn(move, 'power')) return null
  const {angle, power} = move
  if (!Number.isFinite(angle) || Math.abs(angle) > Math.PI ||
      !Number.isFinite(power) || power < .24 || power > physics.maximum) return null

  const {holes, hole, limit, side} = state
  const index = seat - 1
  const from = state.balls[index]
  if (from.sunk || state.strokes[index] >= limit) return null
  const {x, y, sunk} = physics.predict(tables[holes[hole]], from, angle, power)
  const balls = state.balls.slice(), strokes = state.strokes.slice(), points = state.points.slice()
  balls[index] = {x, y, sunk}
  strokes[index]++
  const won = seat === 1 ? null : holeResult(courses[holes[hole]], balls, strokes[1] === limit)
  const last = {hole, limit, seat, angle, power, from, balls, stroke: strokes[index], won}
  let turn = 3 - seat, winner = null
  let board = {hole, side, limit, strokes, balls}
  if (won !== null) {
    if (won) points[won - 1]++
    const left = holes.length - hole - 1
    if (!left || Math.abs(points[0] - points[1]) > left) {
      turn = 0
      winner = points[0] === points[1] ? 0 : points[0] > points[1] ? 1 : 2
    } else board = teeOff(holes, hole + 1, -side)
  }
  return {state: {holes, ...board, points, last, turn}, turn, winner}
}
