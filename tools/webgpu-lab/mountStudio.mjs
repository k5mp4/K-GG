export function mountStudio({ canvas, controls, settings, reset }) {
  const modes = ['Fluid', 'Particles', 'Fluid + Particles']
  const initial = settings.mode
  function mount(restart) {
    document.title = 'K-GG · Fluid & Particles'
    document.body.style =
      'margin:0;background:#0d1017;color:#edf1fb;font:14px system-ui;color-scheme:dark;accent-color:#52dccc'
    const root = document.createElement('main')
    root.style =
      'display:flex;flex-wrap:wrap;justify-content:center;align-items:center;min-height:100vh;gap:28px'
    canvas.style = 'width:min(93vh,96vw);touch-action:none;cursor:crosshair'
    const panel = document.createElement('section')
    panel.style = 'display:grid;gap:10px;width:min(334px,92vw);padding:14px 0'
    root.append(canvas, panel)
    document.body.append(root)
    const title = document.createElement('strong')
    title.textContent = 'K-GG   /   Fluid & Particles'
    title.style = 'font-size:20px'
    const help = document.createElement('span')
    help.textContent = 'Drag on the canvas to stir and add color.'
    help.style = 'color:#abb8ce'
    const select = document.createElement('select')
    select.setAttribute('aria-label', 'View')
    modes.forEach((name) => select.add(new Option(name, name)))
    select.selectedIndex = initial
    select.style =
      'padding:9px;background:#202735;color:white;border:1px solid #394251;border-radius:6px;font:inherit'
    panel.append(title, help, select)
    const particleRows = []
    function slider(key, text, min, max, step, object = controls) {
      const row = document.createElement('label')
      row.style =
        'display:grid;grid-template-columns:110px minmax(0,1fr) 54px;align-items:center;font-variant-numeric:tabular-nums'
      const input = Object.assign(document.createElement('input'), {
        type: 'range',
        min,
        max,
        step,
        value: object[key],
      })
      input.style.minWidth = '0'
      input.setAttribute('aria-label', text)
      const value = document.createElement('output')
      value.style.textAlign = 'right'
      value.textContent = input.value
      row.append(text, input, value)
      panel.append(row)
      input.oninput = () => {
        object[key] = input.valueAsNumber
        value.textContent = input.value
        if ((object === controls && key === 'size') || key === 'count')
          restart()
      }
      if (object === settings && key !== 'radius') particleRows.push(row)
    }
    slider('size', 'Grid', 64, 512, 64)
    slider('viscosity', 'Viscosity', 0, 1, 0.01)
    slider('diffusion', 'Diffusion', 0, 1, 0.01)
    slider('retention', 'Retention', 0, 1, 0.001)
    slider('speed', 'Force', 0, 4, 0.05)
    slider('vorticity', 'Vorticity', 0, 0.5, 0.01)
    slider('dye', 'Dye', 0, 1, 0.01)
    slider('iterations', 'Pressure', 1, 60, 1)
    slider('radius', 'Brush radius', 0.01, 0.2, 0.005, settings)
    slider('count', 'Particles', 1000, 150000, 1000, settings)
    slider('size', 'Dot size', 0.5, 5, 0.05, settings)
    slider('inertia', 'Inertia', 0, 0.99, 0.01, settings)
    slider('coupling', 'Fluid tracking', 0, 1, 0.01, settings)
    select.onchange = () => {
      settings.mode = select.selectedIndex
      particleRows.forEach(
        (row) => (row.style.display = settings.mode ? 'grid' : 'none'),
      )
    }
    select.onchange()
    const auto = document.createElement('label')
    const box = Object.assign(document.createElement('input'), {
      type: 'checkbox',
      checked: true,
    })
    box.onchange = () => (settings.auto = box.checked)
    auto.append(box, ' Automatic jets')
    const bar = document.createElement('div')
    bar.style = 'display:flex;gap:8px'
    const pause = document.createElement('button'),
      clear = document.createElement('button')
    pause.textContent = 'Pause'
    clear.textContent = 'Reset'
    pause.onclick = () => {
      settings.paused = !settings.paused
      pause.textContent = settings.paused ? 'Play' : 'Pause'
    }
    clear.onclick = restart
    for (const btn of [pause, clear]) {
      btn.style =
        'flex:1;border:0;background:#273142;border-radius:6px;padding:9px;font:inherit;cursor:pointer'
      bar.append(btn)
    }
    panel.append(auto, bar)
  }
  mount(reset)
}
