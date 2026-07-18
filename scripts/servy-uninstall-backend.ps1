<#
  Desinstalle le service Windows "BoutiqueServer" cree par servy-install-backend.ps1.
  A utiliser avant de reinstaller le service (changement de port, de chemin, etc.)
  ou pour revenir a un demarrage manuel.

  A executer dans un PowerShell "en tant qu'administrateur".
#>

$ErrorActionPreference = 'Stop'

if (-not (Get-Command servy-cli -ErrorAction SilentlyContinue)) {
    Write-Error "servy-cli introuvable dans le PATH."
    exit 1
}

servy-cli stop --name="BoutiqueServer" 2>$null
servy-cli uninstall --name="BoutiqueServer"

Write-Host "Service 'BoutiqueServer' desinstalle." -ForegroundColor Green
