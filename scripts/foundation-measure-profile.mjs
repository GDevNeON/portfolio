import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { arch, release, totalmem } from 'node:os'
import { sha } from './foundation-measure-static.mjs'

const run = promisify(execFile)
// Project only these fields. No serials, UUIDs, MACs, account, machine,
// adapter, custom power-plan or access-point names enter the receipt.
const windowsProfile = String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$out=[ordered]@{}
try {
  $m=Get-CimInstance Win32_ComputerSystem -Property Manufacturer,Model,SystemFamily,TotalPhysicalMemory -OperationTimeoutSec 5
  $out.manufacturer=$m.Manufacturer
  $out.model=$m.Model
  $out.family=$m.SystemFamily
  $out.totalPhysicalMemoryBytes=$m.TotalPhysicalMemory
} catch {}
try {
  $out.cpu=@(Get-CimInstance Win32_Processor -Property Name -OperationTimeoutSec 5 | Select-Object -ExpandProperty Name -Unique)
} catch {}
try {
  $out.gpu=@(Get-CimInstance Win32_VideoController -Property Name -OperationTimeoutSec 5 | Select-Object -ExpandProperty Name -Unique)
} catch {}
try {
  $os=Get-CimInstance Win32_OperatingSystem -Property Caption,Version,BuildNumber,OSArchitecture -OperationTimeoutSec 5
  $out.os=[ordered]@{caption=$os.Caption;version=$os.Version;build=$os.BuildNumber;architecture=$os.OSArchitecture}
} catch {}
try {
  $active=Get-CimInstance -Namespace root\cimv2\power -ClassName Win32_PowerPlan -Filter 'IsActive = True' -Property InstanceID -OperationTimeoutSec 5
  $out.powerPlan = switch -Regex ($active.InstanceID) {
    '381b4222-f694-41f0-9685-ff5bb260df2e' { 'balanced'; break }
    '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c' { 'high-performance'; break }
    'a1841308-3541-4fab-bc81-f71556f20b4a' { 'power-saver'; break }
    'e9a42b02-d5df-448d-aa00-03f14749eb61' { 'ultimate-performance'; break }
    '.+' { 'other'; break }
  }
} catch {}
try {
  Add-Type -AssemblyName System.Windows.Forms
  $out.powerSource=[System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus.ToString()
} catch {}
try {
  $out.activePhysicalMedia=@(Get-CimInstance -Namespace root\StandardCimv2 -ClassName MSFT_NetAdapter -Property NdisPhysicalMedium -Filter 'HardwareInterface = True AND InterfaceOperationalStatus = 1' -OperationTimeoutSec 5 |
    ForEach-Object { switch ([int]$_.NdisPhysicalMedium) {
      1 {'Wi-Fi'} 8 {'cellular'} 9 {'Wi-Fi'} 10 {'Bluetooth'} 14 {'Ethernet'} default {'unspecified'}
    }} | Sort-Object -Unique)
} catch {}
$out | ConvertTo-Json -Compress -Depth 4
`

export async function readDevice() {
  let fields = {}, query = 'not-windows'
  if (process.platform === 'win32') {
    try {
      const { stdout } = await run('powershell.exe', ['-NoLogo','-NonInteractive','-NoProfile','-Command',windowsProfile], {
        timeout: 35000, windowsHide: true, maxBuffer: 16384, encoding: 'utf8',
      })
      fields = JSON.parse(stdout.replace(/^\uFEFF/, ''))
      query = 'selected Windows CIM fields only'
    } catch {
      // Shell diagnostics can contain private host or installation paths.
      query = 'Windows inventory unavailable'
    }
  }
  const identity = {
    manufacturer: fields.manufacturer || null, model: fields.model || null, family: fields.family || null,
    cpu: fields.cpu?.length ? [...fields.cpu].sort() : null, gpu: fields.gpu?.length ? [...fields.gpu].sort() : null,
    totalPhysicalMemoryBytes: fields.totalPhysicalMemoryBytes || totalmem() || null,
    os: fields.os ?? { platform: process.platform, release: release(), architecture: arch() },
    powerPlan: fields.powerPlan ?? null, powerSource: fields.powerSource ?? null,
    activePhysicalMedia: fields.activePhysicalMedia ?? null,
  }
  return {
    query, ...identity,
    unavailable: Object.entries(identity).filter(([, value]) => value === null).map(([key]) => key),
    identification: /\bg500s\b/i.test([identity.family, identity.model].join(' ')) ?
      'G500s model string observed; physical target not independently confirmed' :
      'No confirmed G500s identity',
  }
}

export async function browserProfile(page, browser, headed) {
  const environment = await page.evaluate(() => {
    const canvas = document.querySelector('.runtimeHost canvas')
    if (!canvas) throw new Error('No rendered lab canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl || gl.isContextLost()) throw new Error('No active renderer')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null
    return {
      viewport: { width: innerWidth, height: innerHeight },
      dpr: devicePixelRatio, drawingWidth: gl.drawingBufferWidth, drawingHeight: gl.drawingBufferHeight,
      webglVersion: gl.getParameter(gl.VERSION), antialias: gl.getContextAttributes()?.antialias ?? null,
      renderer, vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : null,
      angle: renderer && /ANGLE/i.test(renderer) ? renderer : null,
      softwareRenderer: renderer ? /swiftshader|llvmpipe|software|basic render driver|warp\b/i.test(renderer) : null,
      browser: navigator.userAgent.match(/Edg\/[\d.]+/)?.[0] ??
        navigator.userAgent.match(/(?:Headless)?Chrome\/[\d.]+/)?.[0] ?? 'Chromium',
    }
  })
  return {
    ...environment, version: browser.version(), headless: !headed,
    gpuSelection: 'browser default; no requested adapter, ANGLE backend or software renderer',
  }
}

export function profileIdentity(device, browser) {
  // Exclude volatile measures such as available heap and wall-clock timestamps.
  return sha(JSON.stringify({ device, browser }))
}

export function describeProfile(device, browser) {
  return {
    identity: profileIdentity(device, browser), device, browser, scope: 'supplementary',
    transport: 'HTTP 127.0.0.1 loopback; not a Wi-Fi transfer',
    targetEvidence: false, targetVerified: false,
    caveats: [
      'Machine model strings are descriptive, not physical-device acceptance.',
      'An active network type is not a route, access-point identity, location or link-speed measurement.',
      'Power plan is not a thermal, battery, GPU power limit or Windows performance-overlay measurement.',
      ...(browser.headless ? ['Headless rendering is not proof of interactive target performance.'] : []),
      ...(browser.softwareRenderer ? ['Software adapter observed; not a measurement of a physical GPU.'] : []),
    ],
  }
}
