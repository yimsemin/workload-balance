import { useEffect, useRef, useState } from 'react'
import base from './assets/scale/base.webp'
import beam from './assets/scale/beam.webp'
import chip from './assets/scale/chip.webp'
import layout from './assets/scale/layout.json'
import panLeft from './assets/scale/pan-left.webp'
import panRight from './assets/scale/pan-right.webp'
import rimRight from './assets/scale/rim-right.webp'
import still from './assets/sidebar.webp'

const TILT = -8 // 파란 원판이 바닥에 있을 때의 기울기(도). 음수면 왼쪽이 내려간다.
const JUMP = 0.6 // 원판이 날아가는 시간(초)
const ARC = 70 // 포물선 높이(그림 픽셀)
const PARTS = [base, beam, panLeft, panRight, chip, rimRight]

// 마우스가 있는 넓은 화면에서, '동작 줄이기'를 켜지 않았을 때만 움직인다.
const MOVABLE = '(hover: hover) and (min-width: 901px) and (prefers-reduced-motion: no-preference)'

export function Scale() {
  const [movable, setMovable] = useState(() => matchMedia(MOVABLE).matches)
  const [loaded, setLoaded] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const query = matchMedia(MOVABLE)
    const change = () => { setMovable(query.matches); setLoaded(0) }
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  useEffect(() => {
    const el = box.current
    if (!movable || !el) return
    const part = (name: string) => el.querySelector<HTMLElement>(`[data-part="${name}"]`)!
    const [arm, left, right, disc, rim] = ['beam', 'left', 'right', 'chip', 'rim'].map(part)
    const { width, height, pivot, leftPan, rightPan, chip: ground, chipInPan } = layout
    const move = (x: number, y: number) => `translate(${(x / width) * 100}%, ${(y / height) * 100}%)`

    let hover = false
    let inPan = false // 원판이 향하는 곳
    let flight = 0 // 0: 바닥, 1: 접시 안
    let angle = TILT
    let speed = 0
    let last = 0
    let frame = 0

    const draw = () => {
      const radian = (angle * Math.PI) / 180
      // 접시는 수평을 유지한 채 팔 끝을 따라 움직인다.
      const offset = ([x]: number[]) => [(x - pivot[0]) * (Math.cos(radian) - 1), (x - pivot[0]) * Math.sin(radian)]
      const [lx, ly] = offset(leftPan)
      const [rx, ry] = offset(rightPan)
      arm.style.transform = `rotate(${angle}deg)`
      left.style.transform = move(lx, ly)
      right.style.transform = rim.style.transform = move(rx, ry)
      // 옆의 인형에 닿지 않도록 먼저 위로 뛰어오른 뒤 옆으로 간다.
      const x = (chipInPan[0] + rx - ground[0]) * flight ** 1.4
      const y = (chipInPan[1] + ry - ground[1]) * flight - 4 * ARC * flight * (1 - flight)
      disc.style.transform = move(x, y)
      // 내려앉는 동안에만 접시 앞 테두리가 원판(z-index 1)을 가린다.
      rim.style.zIndex = flight > 0.7 ? '2' : '0'
    }

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      // 날아가는 중에는 끝까지 간 다음 방향을 바꾼다.
      if (flight === 0 || flight === 1) inPan = hover
      const before = flight
      flight = inPan ? Math.min(1, flight + dt / JUMP) : Math.max(0, flight - dt / JUMP)
      if (before < 1 && flight === 1) speed += 14 // 내려앉는 충격
      const goal = flight === 1 ? 0 : TILT
      speed += (60 * (goal - angle) - 5.5 * speed) * dt
      angle += speed * dt
      draw()
      const settled = flight === Number(hover) && Math.abs(goal - angle) < 0.02 && Math.abs(speed) < 0.1
      frame = settled ? 0 : requestAnimationFrame(step)
    }

    const wake = (next: boolean) => {
      hover = next
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    }
    const enter = () => wake(true)
    const leave = () => wake(false)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    draw()
    return () => {
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      cancelAnimationFrame(frame)
    }
  }, [movable])

  // 조각을 모두 불러오기 전이나 움직이지 않는 환경에서는 원래 그림을 보여 준다.
  const ready = movable && loaded >= PARTS.length
  const piece = (src: string, name: string) => (
    <img src={src} alt="" data-part={name} onLoad={() => setLoaded((n) => n + 1)} />
  )
  return (
    <>
      {!ready && <img className="aside-art" src={still} alt="" width={160} height={150} />}
      {movable && (
        <div className="scale" hidden={!ready}>
          <div ref={box} style={{ aspectRatio: `${layout.width} / ${layout.height}` }}>
            {piece(base, 'base')}
            <img src={beam} alt="" data-part="beam" onLoad={() => setLoaded((n) => n + 1)}
              style={{ transformOrigin: `${(layout.pivot[0] / layout.width) * 100}% ${(layout.pivot[1] / layout.height) * 100}%` }} />
            {piece(panLeft, 'left')}
            {piece(panRight, 'right')}
            {piece(chip, 'chip')}
            {piece(rimRight, 'rim')}
          </div>
        </div>
      )}
    </>
  )
}
