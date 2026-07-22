param(
  [string]$ProjectRoot = "F:\OpenAI Hackthon\treasury-raid"
)

$ErrorActionPreference = "Stop"
$artifactRoot = Join-Path $ProjectRoot "artifacts\demo-video"
$frameRoot = Join-Path $artifactRoot "frames"
$audioRoot = Join-Path $artifactRoot "audio"
$segmentRoot = Join-Path $artifactRoot "segments"
$ffmpeg = Join-Path $ProjectRoot "artifacts\demo-video-tools\node_modules\ffmpeg-static\ffmpeg.exe"
$rawOutput = Join-Path $artifactRoot "Treasury-Raid-Build-Week-Demo-raw.mp4"
$output = Join-Path $artifactRoot "Treasury-Raid-Build-Week-Demo-final.mp4"

if (-not (Test-Path -LiteralPath $ffmpeg)) {
  throw "ffmpeg-static was not found at $ffmpeg"
}

$clips = @(
  @{
    Image = "01-cover.png"
    Title = "TREASURY RAID | THE LIVING RUNWAY"
    Subtitle = "Let the digital twin fail first"
    Text = "Most cash crises do not begin with insolvency. They begin with timing: money exists on paper, but it cannot reach the right account before the right obligation settles. Treasury Raid turns that hidden chain into a world you can explore, attack, and defend."
  },
  @{
    Image = "02-hero.png"
    Title = "A PLAYABLE 91-DAY LIQUIDITY TWIN"
    Subtitle = "Search for the smallest future that breaks the company"
    Text = "This is The Living Runway: a playable, adversarial, ninety-one-day corporate-liquidity digital twin. Instead of predicting one future, it searches for the smallest plausible future that breaks the company, then proves which defenses still work."
  },
  @{
    Image = "03-onboarding.png"
    Title = "THE CITY IS THE FINANCIAL MODEL"
    Subtitle = "Amount | timing | probability | availability | credit | priority"
    Text = "The city is the financial model. Invoice crates are receivable promises. Their size is amount, their clock is arrival day, and their color is payment risk. Aqua water is settled, unrestricted cash. Purple tanks are restricted reserves. The covenant bank controls credit access, and the highest-priority road ends at real people waiting for payroll."
  },
  @{
    Image = "04-scout.png"
    Title = "STEP 1 | SCOUT"
    Subtitle = "880K USD Northstar | Day 17 | 62 PERCENT payment probability"
    Text = "I start by scanning Northstar: eight hundred eighty thousand dollars, due on Day seventeen, with a sixty-two percent payment probability. The invoice is economically real, but it is not usable liquidity until it settles."
  },
  @{
    Image = "05-financial-map.png"
    Title = "ONE OBJECT | ONE FINANCIAL MEANING"
    Subtitle = "Invoice > settlement > reserve > covenant > payroll"
    Text = "The financial map makes the causal path explicit. Promised revenue enters the invoice harbor, moving coins represent cleared settlement, the reserve lock separates usable from legally held cash, the covenant bridge represents draw eligibility, and the payroll homes expose the final human obligation."
  },
  @{
    Image = "06-raid.png"
    Title = "STEP 2 | MINIMUM VIABLE BANKRUPTCY"
    Subtitle = "A deletion-tested three-shock failure chain"
    Text = "Now I release the Minimum Viable Bankruptcy raid. The verified chain has only three shocks: Northstar slips twelve days; the processor locks another one hundred eighty thousand dollars; and the covenant test moves forward two days. The receivable falls out of the borrowing base, the credit bridge closes, and Day twenty-eight payroll is short. Remove any one shock and the failure disappears."
  },
  @{
    Image = "07-action-lab.png"
    Title = "STEP 3 | COUNTERPLAY"
    Subtitle = "Collection timing | credit timing | cash preservation"
    Text = "At the Treasury Action Lab I compare three physical defense routes: accelerate collection, draw credit before eligibility freezes, or preserve cash through reversible capex deferral. Every option has an owner, deadline, dependency, estimated impact, and hard guardrail. I choose the bounded prepayment route. It changes a simulation branch; it never books imaginary cash."
  },
  @{
    Image = "08-fortified.png"
    Title = "STEP 4 | CONTAIN"
    Subtitle = "The chain turns blue only when payroll can actually settle"
    Text = "The fortified branch restores the full path from invoice to payroll. The red causal chain turns blue only after usable liquidity crosses the reserve and credit gates in time to reach every payroll home. That is the win condition, not a cosmetic score."
  },
  @{
    Image = "09-gpt-director.png"
    Title = "GPT-5.6 RAID DIRECTOR"
    Subtitle = "Strict structured reasoning over engine-authoritative evidence"
    Text = "GPT-five-point-six is the Raid Director. The deterministic engine supplies authoritative metrics and evidence; the Responses API returns a strictly structured causal brief and bounded action pack. The model may explain, challenge hidden assumptions, and propose. It can never change balances, settlements, borrowing eligibility, or covenant results. An explicit deterministic fallback preserves offline reproducibility."
  },
  @{
    Image = "10-audit.png"
    Title = "FINANCIAL KERNEL | AUDITABLE BY DESIGN"
    Subtitle = "Double-entry | legal boundaries | Monte Carlo | shadow tail"
    Text = "Under the world is a timestamped, double-entry ledger using integer minor units, legal-entity and currency boundaries, restricted-cash rules, settlement priority, borrowing-base eligibility, and versioned covenant tests. Seeded correlated Monte Carlo paths estimate survival and expected shortfall. A shadow tail watches Days ninety-two through three hundred sixty-five, so the player cannot win by pushing a problem one day beyond the forecast."
  },
  @{
    Image = "11-fallback.png"
    Title = "RELIABLE BY DEFAULT | BUILT WITH CODEX"
    Subtitle = "Playable 2D continuity when WebGL is unavailable"
    Text = "Codex helped build and adversarially review the full stack: the finance kernel, invariant tests, reverse-stress search, Three.js world, gameplay, accessibility, and WebGL recovery. If WebGL fails, a fully playable two-dimensional continuity twin appears instead of a frozen loader. Treasury Raid makes corporate liquidity causal, auditable, and playable. Let the digital twin fail first, so the real company does not have to."
  }
)

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = 2
$synth.Volume = 100
try {
  $synth.SelectVoiceByHints(
    [System.Speech.Synthesis.VoiceGender]::Male,
    [System.Speech.Synthesis.VoiceAge]::Adult,
    0,
    [System.Globalization.CultureInfo]::GetCultureInfo("en-US")
  )
} catch {
  Write-Host "Using the default installed English voice."
}

$concatLines = New-Object System.Collections.Generic.List[string]
for ($index = 0; $index -lt $clips.Count; $index++) {
  $number = "{0:D2}" -f ($index + 1)
  $clip = $clips[$index]
  $image = Join-Path $frameRoot $clip.Image
  $wave = Join-Path $audioRoot ("$number.wav")
  $segment = Join-Path $segmentRoot ("$number.mp4")

  if (-not (Test-Path -LiteralPath $image)) {
    throw "Missing frame: $image"
  }

  $synth.SetOutputToWaveFile($wave)
  $synth.Speak($clip.Text)
  $synth.SetOutputToNull()

  $escapedTitle = $clip.Title.Replace("'", "").Replace(":", "\:")
  $escapedSubtitle = $clip.Subtitle.Replace("'", "").Replace(":", "\:")
  $filter = "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720," +
    "drawbox=x=0:y=604:w=1280:h=116:color=0x061a21@0.88:t=fill," +
    "drawtext=fontfile='C\:/Windows/Fonts/arialbd.ttf':text='$escapedTitle':fontcolor=white:fontsize=28:x=42:y=625," +
    "drawtext=fontfile='C\:/Windows/Fonts/arial.ttf':text='$escapedSubtitle':fontcolor=0x79e7d7:fontsize=19:x=42:y=670," +
    "fade=t=in:st=0:d=0.28"

  & $ffmpeg -y -hide_banner -loglevel error -loop 1 -i $image -i $wave `
    -vf $filter -c:v libx264 -preset medium -tune stillimage -r 30 -pix_fmt yuv420p `
    -c:a aac -b:a 192k -shortest $segment
  if ($LASTEXITCODE -ne 0) {
    throw "Failed to encode segment $number"
  }

  $normalizedPath = $segment.Replace("\", "/")
  $concatLines.Add("file '$normalizedPath'")
}

$synth.Dispose()
$concatPath = Join-Path $artifactRoot "concat.txt"
[System.IO.File]::WriteAllLines($concatPath, $concatLines, [System.Text.UTF8Encoding]::new($false))

& $ffmpeg -y -hide_banner -loglevel error -f concat -safe 0 -i $concatPath `
  -c copy -movflags +faststart -metadata title="Treasury Raid - OpenAI Build Week Demo" $rawOutput
if ($LASTEXITCODE -ne 0) {
  throw "Failed to concatenate demo video"
}

# The Build Week requirement is under three minutes. A small 1.13x delivery
# speed keeps the narration clear while making the final cut 2:53.
& $ffmpeg -y -hide_banner -loglevel error -i $rawOutput `
  -filter_complex "[0:v]setpts=PTS/1.13[v];[0:a]atempo=1.13[a]" `
  -map "[v]" -map "[a]" -c:v libx264 -preset medium -pix_fmt yuv420p `
  -c:a aac -b:a 160k -movflags +faststart `
  -metadata title="Treasury Raid - OpenAI Build Week Demo" $output
if ($LASTEXITCODE -ne 0) {
  throw "Failed to create the under-three-minute final cut"
}

Write-Output $output
