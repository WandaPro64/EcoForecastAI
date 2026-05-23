# EcoForecast AI - Standalone Android App

## Overview
This is a standalone Android application for renewable energy prediction. The app works completely offline from a backend server and calls the Open-Meteo API directly to fetch weather data and predict solar and wind energy output.

## Project Structure

### Required Files and Folders for Android App

```
ai_model_prediction_power_output/
├── www/                          # Web app files (main content directory)
│   ├── index.html               # Main HTML file
│   ├── css/
│   │   └── style.css           # Styling
│   ├── js/
│   │   └── main.js             # JavaScript with API calls
│   └── assets/                  # (Optional) Icons and images
│
├── capacitor.config.json        # Capacitor configuration
├── package.json                 # Node dependencies
│
└── android/                     # (Will be created by Capacitor)
    └── app/
        └── src/
            └── main/
                ├── AndroidManifest.xml
                ├── res/
                └── java/
```

### Core Files Created

1. **www/index.html** - Standalone HTML file with:
   - No Flask template syntax
   - Direct links to CSS/JS files
   - Mobile-responsive design
   - Location input and live geolocation button

2. **www/js/main.js** - Client-side JavaScript with:
   - Direct API calls to Open-Meteo (https://api.open-meteo.com)
   - Capacitor Geolocation plugin integration
   - Client-side energy simulation
   - Chart.js visualization
   - Auto-refresh functionality

3. **www/css/style.css** - Styling with:
   - Dark theme
   - Glassmorphism effects
   - Responsive design

4. **capacitor.config.json** - Capacitor configuration:
   - App ID: com.ecoforecast.ai
   - App Name: EcoForecast AI
   - Web directory: www
   - Android settings

5. **package.json** - Node.js dependencies:
   - @capacitor/core
   - @capacitor/android
   - @capacitor/geolocation

## Setup Instructions

### Prerequisites
- Node.js (v16 or higher)
- Android Studio
- Java JDK 17 or higher

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Initialize Capacitor (if not already done)
```bash
npx cap init
```
This will ask for:
- App name: `EcoForecast AI`
- App package ID: `com.ecoforecast.ai`
- Web asset directory: `www`

### Step 3: Add Android Platform
```bash
npx cap add android
```

This creates the `android/` folder with all necessary Android project files.

### Step 4: Sync Web Files to Android
```bash
npx cap sync android
```

This copies files from `www/` to Android's assets folder.

### Step 5: Open in Android Studio
```bash
npx cap open android
```

### Step 6: Configure Android Permissions

The `android/app/src/main/AndroidManifest.xml` file will need these permissions:

```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-feature android:name="android.hardware.location.gps" />
```

Capacitor should add these automatically when you add the geolocation plugin.

### Step 7: Build APK in Android Studio
1. In Android Studio, select **Build → Build Bundle(s) / APK(s) → Build APK(s)**
2. Wait for build to complete
3. APK will be in `android/app/build/outputs/apk/debug/app-debug.apk`

## Features

### Current Features
- ✅ Real-time weather data from Open-Meteo API
- ✅ Current solar and wind energy output prediction
- ✅ Hourly forecast (24 hours, 7 days)
- ✅ Live geolocation using Capacitor plugin
- ✅ Manual location input (latitude/longitude)
- ✅ Interactive charts (Chart.js)
- ✅ Dark theme UI with glassmorphism
- ✅ Fully offline from Flask backend

### How It Works
1. App loads HTML/CSS/JS from `www/` folder
2. JavaScript fetches weather data from Open-Meteo API
3. Client-side algorithm simulates energy output based on:
   - Cloud cover (affects solar output)
   - Wind speed (affects wind output)
4. Data is visualized using Chart.js
5. Geolocation uses Capacitor's native plugin

## API Used

**Open-Meteo API** (Free, no API key required)
- Base URL: `https://api.open-meteo.com/v1/forecast`
- Current weather endpoint
- Hourly forecast endpoint
- Parameters: latitude, longitude, current/hourly variables

## Energy Simulation Algorithm

```javascript
sunlightFactor = (100 - cloudCover) / 100.0
windFactor = min(windSpeed / 15.0, 1.0)

solarOutput = sunlightFactor * 50  // kW
windOutput = windFactor * 50       // kW
totalOutput = solarOutput + windOutput
```

## Customization

### Change Location Defaults
Edit `www/index.html` lines 40-41:
```html
<input ... value="-10.60">  <!-- Default latitude -->
<input ... value="34.10">   <!-- Default longitude -->
```

### Change Energy Capacity
Edit `www/js/main.js` lines 48-49:
```javascript
const solarOut = sunlightFactor * 50;  // Change 50 to your solar capacity
const windOut = windFactor * 50;       // Change 50 to your wind capacity
```

### Change App Theme
Edit `www/css/style.css` variables:
```css
--primary-color: #4e54c8;
--dark-bg: #1a1a2e;
```

## Troubleshooting

### Issue: Geolocation not working
- Ensure location permissions are granted in Android settings
- Check AndroidManifest.xml has location permissions

### Issue: No weather data
- Check internet connection
- Verify API URL is correct
- Check browser console for errors

### Issue: Charts not displaying
- Ensure Chart.js CDN is accessible
- Check console for JavaScript errors

## Notes

- No backend server required
- No Python/Flask needed on device
- All processing happens client-side
- Requires internet for API calls
- Works on Android 5.0+ (API level 21+)

## Future Enhancements

Possible improvements:
- Add ML model for better predictions (TensorFlow.js)
- Local storage for offline data caching
- Push notifications for energy alerts
- Export data to CSV
- Multiple location profiles
