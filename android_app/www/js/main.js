// Capacitor imports - will be available when running in Capacitor
const isCapacitor = window.Capacitor !== undefined;
let Geolocation = null;

// Initialize Capacitor plugins if available
if (isCapacitor) {
    Geolocation = window.Capacitor.Plugins.Geolocation;
}

document.addEventListener('DOMContentLoaded', function () {
    // Elements
    const solarOutput = document.getElementById('solarOutput');
    const windOutput = document.getElementById('windOutput');
    const totalOutput = document.getElementById('totalOutput');
    const currentTemp = document.getElementById('currentTemp');
    const weatherDesc = document.getElementById('weatherDesc');

    // New Elements
    const latInput = document.getElementById('latInput');
    const lonInput = document.getElementById('lonInput');
    const liveLocBtn = document.getElementById('liveLocBtn');
    const updateBtn = document.getElementById('updateBtn');
    const energyTypeSelect = document.getElementById('energyType');
    const timeframeSelect = document.getElementById('timeframe');
    const forecastTitle = document.getElementById('forecastTitle');

    // Chart context
    const ctx = document.getElementById('forecastChart').getContext('2d');
    let forecastChart;
    let currentForecastData = []; // Store data for filtering

    // Initialize Model Service
    const modelService = new EnergyModelService();
    const trainBtn = document.getElementById('trainBtn');

    // Get current coordinates
    function getCoords() {
        return {
            lat: parseFloat(latInput.value) || -10.60,
            lon: parseFloat(lonInput.value) || 34.10
        };
    }

    // Simulate energy output based on weather data
    function simulateEnergyOutput(weatherData) {
        return modelService.simulateEnergyOutput(weatherData);
    }

    // Fetch Current Weather from Open-Meteo API
    async function fetchCurrentWeather() {
        const { lat, lon } = getCoords();
        try {
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&timezone=auto`;

            const response = await fetch(url);
            const data = await response.json();

            if (!data.current) {
                console.error('No current weather data');
                return;
            }

            const current = data.current;
            const weatherData = {
                temperature: current.temperature_2m,
                relative_humidity: current.relative_humidity_2m,
                wind_speed_10m: current.wind_speed_10m,
                cloud_cover: current.cloud_cover
            };

            // Simulate energy output
            const energyOutput = simulateEnergyOutput(weatherData);

            solarOutput.textContent = `${energyOutput.solar_output} kW`;
            windOutput.textContent = `${energyOutput.wind_output} kW`;
            totalOutput.textContent = `${energyOutput.total_output} kW`;
            currentTemp.textContent = `${weatherData.temperature.toFixed(1)}°C`;
            weatherDesc.textContent = `Wind: ${weatherData.wind_speed_10m.toFixed(1)} km/h | Cloud: ${weatherData.cloud_cover.toFixed(0)}%`;

        } catch (error) {
            console.error('Error fetching weather:', error);
            weatherDesc.textContent = 'Error loading weather';
        }
    }

    // Fetch Forecast from Open-Meteo API
    async function fetchForecast() {
        const { lat, lon } = getCoords();
        const days = parseInt(timeframeSelect.value);
        // Open-Meteo free tier limit is 16 days
        const apiDays = Math.min(days, 16);

        try {
            const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&timezone=auto&forecast_days=${apiDays}`;

            const response = await fetch(url);
            const data = await response.json();

            if (!data.hourly) {
                console.error('No forecast data');
                return;
            }

            const hourly = data.hourly;
            const forecastData = [];
            const rawForecastItems = [];

            // Prepare data for model
            for (let i = 0; i < hourly.time.length; i++) {
                rawForecastItems.push({
                    temperature_2m: hourly.temperature_2m[i],
                    relative_humidity_2m: hourly.relative_humidity_2m[i],
                    wind_speed_10m: hourly.wind_speed_10m[i],
                    cloud_cover: hourly.cloud_cover[i]
                });
            }

            // Try to get predictions from model
            let modelPredictions = null;
            try {
                modelPredictions = await modelService.generatePredictions(lat, lon, rawForecastItems);
            } catch (e) {
                console.log("Model prediction failed or no model, falling back to sim");
            }

            // Process hourly data
            for (let i = 0; i < hourly.time.length; i++) {
                const weatherData = rawForecastItems[i];
                let energyOutput;

                if (modelPredictions && modelPredictions[i]) {
                    // Use model prediction
                    const pred = modelPredictions[i];
                    energyOutput = {
                        solar_output: parseFloat(pred.solar.toFixed(2)),
                        wind_output: parseFloat(pred.wind.toFixed(2)),
                        total_output: parseFloat((pred.solar + pred.wind).toFixed(2))
                    };
                } else {
                    // Fallback to simulation
                    energyOutput = simulateEnergyOutput(weatherData);
                }

                forecastData.push({
                    date: new Date(hourly.time[i]),
                    temperature_2m: hourly.temperature_2m[i],
                    relative_humidity_2m: hourly.relative_humidity_2m[i],
                    wind_speed_10m: hourly.wind_speed_10m[i],
                    cloud_cover: hourly.cloud_cover[i],
                    predicted_solar: energyOutput.solar_output,
                    predicted_wind: energyOutput.wind_output,
                    predicted_total: energyOutput.total_output
                });
            }

            // Extrapolate if requested days > apiDays
            if (days > apiDays) {
                const extraDays = days - apiDays;
                // Get the last 24 hours of data to repeat
                const last24Hours = forecastData.slice(-24);

                for (let i = 0; i < extraDays; i++) {
                    for (const item of last24Hours) {
                        // Create a copy of the item
                        const newItem = { ...item };
                        // Increment date by (i+1) days
                        const newDate = new Date(item.date);
                        newDate.setDate(newDate.getDate() + (i + 1));
                        newItem.date = newDate;
                        forecastData.push(newItem);
                    }
                }
            }

            currentForecastData = forecastData;
            renderChart();

            // Update title to indicate source
            const sourceText = modelPredictions ? "AI Model Prediction" : "Simulation Model";
            document.querySelector('#forecast p').textContent = `Prediction using ${sourceText}`;

        } catch (error) {
            console.error('Error fetching forecast:', error);
        }
    }

    // Render Chart based on selection
    function renderChart() {
        if (!currentForecastData.length) return;

        const selectedType = energyTypeSelect.value;
        const displayData = currentForecastData;

        const labels = displayData.map(item => {
            const date = item.date;
            // Show date if more than 24 hours (daily view)
            if (timeframeSelect.value > 1) {
                return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
            }
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        });

        let datasets = [];

        if (selectedType === 'solar') {
            datasets.push({
                label: 'Predicted Solar Output (kW)',
                data: displayData.map(item => item.predicted_solar),
                borderColor: '#ffc107',
                backgroundColor: 'rgba(255, 193, 7, 0.2)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 4
            });
        } else if (selectedType === 'wind') {
            datasets.push({
                label: 'Predicted Wind Output (kW)',
                data: displayData.map(item => item.predicted_wind),
                borderColor: '#0dcaf0',
                backgroundColor: 'rgba(13, 202, 240, 0.2)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 4
            });
        } else {
            // Total: Show both Solar and Wind overlapping
            datasets.push({
                label: 'Solar Output (kW)',
                data: displayData.map(item => item.predicted_solar),
                borderColor: '#ffc107',
                backgroundColor: 'rgba(255, 193, 7, 0.2)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 4
            });
            datasets.push({
                label: 'Wind Output (kW)',
                data: displayData.map(item => item.predicted_wind),
                borderColor: '#0dcaf0',
                backgroundColor: 'rgba(13, 202, 240, 0.2)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 4
            });
        }

        if (forecastChart) {
            forecastChart.destroy();
        }

        forecastChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: { color: '#fff' }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: 'rgba(255, 255, 255, 0.1)' },
                        ticks: { color: 'rgba(255, 255, 255, 0.7)' },
                        title: { display: true, text: 'Power (kW)', color: 'rgba(255, 255, 255, 0.5)' }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: 'rgba(255, 255, 255, 0.7)', maxTicksLimit: 8 }
                    }
                },
                interaction: {
                    mode: 'nearest',
                    axis: 'x',
                    intersect: false
                }
            }
        });
    }

    // Update Button Handler
    updateBtn.addEventListener('click', function () {
        fetchCurrentWeather();
        fetchForecast();
    });

    // Train Button Handler
    if (trainBtn) {
        const trainStatus = document.getElementById('trainStatus');

        trainBtn.addEventListener('click', async function () {
            // const originalText = trainBtn.innerHTML; // No longer needed as we reset hardcoded text
            trainBtn.disabled = true;
            trainBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Training...';
            if (trainStatus) trainStatus.textContent = 'Fetching historical data and training models...';

            const { lat, lon } = getCoords();

            try {
                await modelService.trainModel(lat, lon, (status) => {
                    console.log(status);
                    if (trainStatus) {
                        // Map status messages to be more user friendly if needed
                        trainStatus.textContent = status;
                    }
                });

                if (trainStatus) {
                    trainStatus.textContent = 'Training Complete! Models updated.';
                    trainStatus.classList.remove('text-info', 'text-danger');
                    trainStatus.classList.add('text-success');
                }

                // Refresh forecast to use new model
                fetchForecast();

            } catch (error) {
                console.error("Training failed:", error);
                if (trainStatus) {
                    trainStatus.textContent = 'Training Failed: ' + error.message;
                    trainStatus.classList.remove('text-info', 'text-success');
                    trainStatus.classList.add('text-danger');
                }
            } finally {
                trainBtn.disabled = false;
                trainBtn.innerHTML = '<i class="fas fa-brain me-2"></i>Train Model';

                setTimeout(() => {
                    if (trainStatus) {
                        trainStatus.textContent = '';
                        trainStatus.classList.remove('text-success', 'text-danger');
                        trainStatus.classList.add('text-info');
                    }
                }, 5000);
            }
        });
    }

    // Live Location Handler
    liveLocBtn.addEventListener('click', async function () {
        liveLocBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

        try {
            let position;

            // Use Capacitor Geolocation if available
            if (isCapacitor && Geolocation) {
                // Check permissions first
                const permStatus = await Geolocation.checkPermissions();

                if (permStatus.location !== 'granted') {
                    const request = await Geolocation.requestPermissions();
                    if (request.location !== 'granted') {
                        throw new Error("Location permission denied");
                    }
                }

                const coordinates = await Geolocation.getCurrentPosition();
                position = {
                    coords: {
                        latitude: coordinates.coords.latitude,
                        longitude: coordinates.coords.longitude
                    }
                };
            } else if (navigator.geolocation) {
                // Fallback to browser geolocation
                position = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject);
                });
            } else {
                throw new Error("Geolocation not supported");
            }

            latInput.value = position.coords.latitude.toFixed(4);
            lonInput.value = position.coords.longitude.toFixed(4);
            liveLocBtn.innerHTML = '<i class="fas fa-crosshairs me-1"></i> Live';

            // Auto update after getting location
            fetchCurrentWeather();
            fetchForecast();

        } catch (error) {
            console.error('Geolocation error:', error);
            liveLocBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Error';

            // Show alert if permission denied
            if (error.message.includes("permission")) {
                alert("Please enable location permissions to use this feature.");
            }

            setTimeout(() => {
                liveLocBtn.innerHTML = '<i class="fas fa-crosshairs me-1"></i> Live';
            }, 2000);
        }
    });

    // Energy Type Change Handler
    energyTypeSelect.addEventListener('change', renderChart);

    // Timeframe Change Handler
    timeframeSelect.addEventListener('change', function () {
        const days = this.value;
        if (days == 1) {
            forecastTitle.textContent = "Daily Prediction";
        } else if (days == 7) {
            forecastTitle.textContent = "Weekly Prediction";
        } else if (days == 30) {
            forecastTitle.textContent = "Monthly Prediction";
        }
        fetchForecast();
    });

    // Initial Load
    fetchCurrentWeather();
    fetchForecast();

    // Auto-refresh every 10 minutes
    setInterval(fetchCurrentWeather, 600000);
});
