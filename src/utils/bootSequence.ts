export type BootTone = 'primary' | 'muted' | 'ok' | 'info' | 'warn' | 'dim'

export interface BootSegment {
  text: string
  tone: BootTone
}

export interface BootLogEntry {
  timeSec: number
  segments: readonly BootSegment[]
}

export type BootFramePhase = 'log' | 'login' | 'blackout' | 'done'

export interface BootLoginLine {
  segments: readonly BootSegment[]
  hasCursor?: boolean
}

export interface BootFrameState {
  phase: BootFramePhase
  logLines: readonly (readonly BootSegment[])[]
  loginLines: readonly BootLoginLine[]
  cursorVisible: boolean
}

export interface BootTimeline {
  logEntries: readonly BootLogEntry[]
  loginStartSec: number
  blackoutStartSec: number
  totalSec: number
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0 || 1
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const KERNEL_MESSAGES: readonly string[] = [
  'Linux version 6.12.4-slowfr (gcc 14.2.0) #1 SMP PREEMPT_DYNAMIC',
  'Command line: BOOT_IMAGE=/vmlinuz-6.12.4-slowfr root=UUID=a8c2-99f1 ro quiet',
  'BIOS-e820: [mem 0x0000000000100000-0x00000007feffffff] usable',
  'smpboot: Allowing 16 CPUs, 0 hotplug CPUs',
  'Memory: 32611204K/33452032K available',
  'ACPI: Core revision 20240827',
  'nvme nvme0: pci function 0000:01:00.0 (16/0/0 poll queues)',
  'nvme0n1: p1 p2 p3',
  'EXT4-fs (nvme0n1p2): mounted filesystem with ordered data mode.',
]

type UnitStatus = 'OK' | 'WARN' | '..'

const UNIT_MESSAGES: readonly [UnitStatus, string][] = [
  ['OK', 'Reached target Local File Systems.'],
  ['OK', 'Started Journal Service.'],
  ['OK', 'Started Load Kernel Modules.'],
  ['..', 'Starting Network Manager...'],
  ['OK', 'Started Network Manager.'],
  ['OK', 'Reached target Network Online.'],
  ['OK', 'Started Constanta NTP Time Synchronization.'],
  ['WARN', 'thermald: cpu0 package 84C, applying power cap'],
  ['OK', 'Started Doto Variable Font Rasterizer.'],
  ['OK', 'Started Pixel 7 Pro EXIF Archive Indexer.'],
  ['..', 'Connecting Lanyard Presence Socket...'],
  ['OK', 'Connected Lanyard Presence Socket.'],
  ['OK', 'Started Spotify Preview Audio Pipeline.'],
  ['OK', 'Started User Login Management.'],
  ['OK', 'Reached target Multi-User System.'],
  ['OK', 'Reached target Graphical Interface.'],
]

const LOGIN_USERNAME = 'vix2powered'
const LAUNCH_COMMAND = './start-ui --cutscene'

export function createBootTimeline(seed = 42): BootTimeline {
  const rand = createSeededRng(seed)
  const logEntries: BootLogEntry[] = []

  let t = 0
  let kernelClock = 0

  for (let i = 0; i < KERNEL_MESSAGES.length; i += 1) {
    kernelClock += 0.018 + rand() * 0.14
    logEntries.push({
      timeSec: t,
      segments: [
        { text: `[${kernelClock.toFixed(6).padStart(10)}] `, tone: 'dim' },
        { text: KERNEL_MESSAGES[i], tone: 'muted' },
      ],
    })
    t += i < 3 ? 0.015 : 0.032 + rand() * 0.048
  }

  t += 0.12

  for (const [status, message] of UNIT_MESSAGES) {
    const prefix: readonly BootSegment[] =
      status === 'OK'
        ? [
            { text: '[  ', tone: 'primary' },
            { text: 'OK', tone: 'ok' },
            { text: '  ] ', tone: 'primary' },
          ]
        : status === 'WARN'
          ? [
              { text: '[ ', tone: 'primary' },
              { text: 'WARN', tone: 'warn' },
              { text: ' ] ', tone: 'primary' },
            ]
          : [{ text: '         ', tone: 'primary' }]

    logEntries.push({
      timeSec: t,
      segments: [
        ...prefix,
        { text: message, tone: status === '..' ? 'muted' : 'primary' },
      ],
    })
    t += status === '..' ? 0.055 + rand() * 0.05 : 0.045 + rand() * 0.095
  }

  const loginStartSec = t + 0.24
  const loginDurationSec = 1.95
  const blackoutStartSec = loginStartSec + loginDurationSec
  const blackoutDurationSec = 0.22

  return {
    logEntries,
    loginStartSec,
    blackoutStartSec,
    totalSec: blackoutStartSec + blackoutDurationSec,
  }
}

export function evaluateBootFrame(
  timeline: BootTimeline,
  elapsedSec: number,
  maxRows = 22,
): BootFrameState {
  const clampedSec = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0)

  if (clampedSec >= timeline.totalSec) {
    return {
      phase: 'done',
      logLines: [],
      loginLines: [],
      cursorVisible: false,
    }
  }

  if (clampedSec >= timeline.blackoutStartSec) {
    return {
      phase: 'blackout',
      logLines: [],
      loginLines: [],
      cursorVisible: false,
    }
  }

  if (clampedSec < timeline.loginStartSec) {
    const visible = timeline.logEntries.filter((entry) => entry.timeSec <= clampedSec)
    const sliceStart = Math.max(0, visible.length - maxRows)
    return {
      phase: 'log',
      logLines: visible.slice(sliceStart).map((entry) => entry.segments),
      loginLines: [],
      cursorVisible: Math.floor(clampedSec * 6) % 2 === 0,
    }
  }

  const u = clampedSec - timeline.loginStartSec
  const cursorVisible = Math.floor(u * 4) % 2 === 0

  const typedChars = Math.max(
    0,
    Math.min(LOGIN_USERNAME.length, Math.floor((u - 0.12) / 0.045)),
  )
  const typedUser = LOGIN_USERNAME.slice(0, typedChars)

  const loginLines: BootLoginLine[] = [
    {
      segments: [
        { text: 'slowfr-os 6.12 LTS ', tone: 'primary' },
        { text: 'slowfr', tone: 'info' },
        { text: ' tty1', tone: 'muted' },
      ],
    },
    { segments: [] },
    {
      segments: [
        { text: 'slowfr login: ', tone: 'primary' },
        { text: typedUser, tone: 'ok' },
      ],
      hasCursor: u < 0.72,
    },
  ]

  if (u >= 0.72) {
    loginLines.push({
      segments: [{ text: 'Password: ', tone: 'primary' }],
      hasCursor: u < 1.0,
    })
  }

  if (u >= 1.0) {
    loginLines.push(
      { segments: [] },
      {
        segments: [
          { text: 'Last login: ', tone: 'muted' },
          { text: 'tty1 (Constanta, RO)', tone: 'primary' },
        ],
      },
      {
        segments: [
          { text: '  System load: ', tone: 'muted' },
          { text: '0.18', tone: 'primary' },
          { text: '   Memory: ', tone: 'muted' },
          { text: '11% of 32GB', tone: 'primary' },
        ],
      },
      {
        segments: [
          { text: '  Runtime:     ', tone: 'muted' },
          { text: 'slowfr-os / doto + exif + telemetry', tone: 'info' },
        ],
      },
      { segments: [] },
    )

    const cmdChars = Math.max(
      0,
      Math.min(LAUNCH_COMMAND.length, Math.floor((u - 1.16) / 0.028)),
    )
    loginLines.push({
      segments: [
        { text: 'vix2powered@slowfr', tone: 'ok' },
        { text: ':', tone: 'primary' },
        { text: '~', tone: 'info' },
        { text: '$ ', tone: 'primary' },
        { text: LAUNCH_COMMAND.slice(0, cmdChars), tone: 'primary' },
      ],
      hasCursor: true,
    })
  }

  return {
    phase: 'login',
    logLines: [],
    loginLines,
    cursorVisible,
  }
}
