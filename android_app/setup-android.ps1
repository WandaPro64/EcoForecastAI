# Quick Setup Script for Android App
# Run this script after cloning/downloading the project

Write-Host "EcoForecast AI - Android App Setup" -ForegroundColor Green
Write-Host "===================================" -ForegroundColor Green
Write-Host ""

# Check if Node.js is installed
Write-Host "1. Checking Node.js installation..." -ForegroundColor Cyan
if (Get-Command node -ErrorAction SilentlyContinue) {
    $nodeVersion = node --version
    Write-Host "   ✓ Node.js found: $nodeVersion" -ForegroundColor Green
} else {
    Write-Host "   ✗ Node.js not found! Please install Node.js from https://nodejs.org/" -ForegroundColor Red
    exit 1
}

# Install npm dependencies
Write-Host ""
Write-Host "2. Installing npm dependencies..." -ForegroundColor Cyan
npm install

# Add Capacitor Android platform (if not exists)
Write-Host ""
Write-Host "3. Adding Android platform..." -ForegroundColor Cyan
if (Test-Path "android") {
    Write-Host "   ✓ Android platform already exists" -ForegroundColor Yellow
} else {
    npx cap add android
}

# Install Geolocation plugin
Write-Host ""
Write-Host "4. Installing Capacitor Geolocation plugin..." -ForegroundColor Cyan
npm install @capacitor/geolocation

# Sync files to Android
Write-Host ""
Write-Host "5. Syncing files to Android..." -ForegroundColor Cyan
npx cap sync android

Write-Host ""
Write-Host "===================================" -ForegroundColor Green
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "1. Open Android Studio: npx cap open android" -ForegroundColor White
Write-Host "2. Wait for Gradle sync to complete" -ForegroundColor White
Write-Host "3. Build APK: Build → Build Bundle(s) / APK(s) → Build APK(s)" -ForegroundColor White
Write-Host "4. APK location: android/app/build/outputs/apk/debug/" -ForegroundColor White
Write-Host ""
