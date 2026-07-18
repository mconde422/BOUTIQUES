<#
  Installe le serveur Node de "Boutique" comme service Windows natif via Servy
  (https://github.com/aelassas/servy), avec demarrage automatique au demarrage
  de Windows (avant meme l'ouverture de session) et redemarrage automatique
  en cas de plantage.

  A executer UNE SEULE FOIS sur le poste du client, dans un PowerShell lance
  "en tant qu'administrateur", apres avoir :
    1) installe Node.js (>=18) et MySQL (via l'installeur officiel MySQL)
    2) copie le projet dans son dossier definitif (ex. C:\Boutique)
    3) rempli backend\.env avec les vraies valeurs (DB_PASSWORD, JWT_SECRET, PORT, ...)
    4) lance "npm install" dans backend\ et applique le schema SQL (voir docs\04-base-de-donnees.md)
    5) installe Servy (servy-cli.exe doit etre dans le PATH)

  Reexecuter ce script apres toute modification (nouveau chemin, nouveau port, etc.)
  necessite d'abord de desinstaller l'ancien service : scripts\servy-uninstall-backend.ps1
#>

$ErrorActionPreference = 'Stop'

function Fail($message) {
    Write-Error $message
    exit 1
}

# 1) servy-cli doit etre joignable
if (-not (Get-Command servy-cli -ErrorAction SilentlyContinue)) {
    Fail "servy-cli introuvable dans le PATH. Installez Servy (https://github.com/aelassas/servy) puis relancez ce script dans une NOUVELLE fenetre PowerShell."
}

# 2) Localiser node.exe
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Fail "node.exe introuvable dans le PATH. Installez Node.js (>=18, https://nodejs.org) puis relancez ce script."
}
$nodePath = $node.Source

# 3) Detecter le service Windows MySQL (installe par le MySQL Installer officiel : MySQL80, MySQL57, ...)
$mysqlService = Get-Service | Where-Object { $_.Name -like 'MySQL*' } | Select-Object -First 1
if ($mysqlService) {
    if ($mysqlService.StartType -ne 'Automatic') {
        Write-Warning "Le service $($mysqlService.Name) n'est pas en demarrage Automatique (actuellement: $($mysqlService.StartType)). Correction..."
        Set-Service -Name $mysqlService.Name -StartupType Automatic
    }
    Write-Host "Service MySQL detecte : $($mysqlService.Name) (demarrage Automatique confirme)" -ForegroundColor Green
} else {
    Write-Warning "Aucun service Windows MySQL detecte (nom commencant par 'MySQL'). Le service du serveur sera installe SANS dependance -- verifiez manuellement que MySQL demarre bien avant d'ajouter --deps."
}

# 4) Chemins du projet : ce script vit dans <racine-projet>\scripts
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
$backendDir  = Join-Path $projectRoot 'backend'
$logsDir     = Join-Path $projectRoot 'logs'

if (-not (Test-Path (Join-Path $backendDir 'server.js'))) {
    Fail "backend\server.js introuvable sous $backendDir. Verifiez que ce script est bien reste dans le dossier scripts\ du projet copie chez le client."
}
if (-not (Test-Path (Join-Path $backendDir '.env'))) {
    Fail "backend\.env introuvable. Copiez backend\.env.example en backend\.env et renseignez les vraies valeurs avant d'installer le service."
}
New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

# 5) Installation du service
$argsList = @(
    'install'
    "--name=BoutiqueServer"
    "--displayName=Boutique - Serveur"
    "--description=Serveur Node.js de l'application Boutique (demarrage automatique)"
    "--path=$nodePath"
    "--startupDir=$backendDir"
    "--params=server.js"
    "--startupType=Automatic"
    "--stdout=$logsDir\out.log"
    "--stderr=$logsDir\err.log"
    "--enableSizeRotation"
    "--rotationSize=10"
    "--enableDateRotation"
    "--dateRotationType=Daily"
    "--maxRotations=14"
    "--enableHealth"
    "--heartbeatInterval=15"
    "--maxFailedChecks=3"
    "--recoveryAction=RestartService"
    "--maxRestartAttempts=5"
)
if ($mysqlService) {
    $argsList += "--deps=$($mysqlService.Name)"
}

Write-Host "`nCommande executee :" -ForegroundColor Cyan
Write-Host ("servy-cli " + ($argsList -join ' '))
Write-Host ""

& servy-cli @argsList

Write-Host "`nService 'BoutiqueServer' installe. Demarrage..." -ForegroundColor Green
servy-cli start --name="BoutiqueServer"
Start-Sleep -Seconds 3
servy-cli status --name="BoutiqueServer"

Write-Host "`nVerification : ouvrez http://localhost:<PORT défini dans backend\.env> dans un navigateur." -ForegroundColor Cyan
Write-Host "Logs : $logsDir\out.log et $logsDir\err.log" -ForegroundColor Cyan
