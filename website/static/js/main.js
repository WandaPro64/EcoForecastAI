document.addEventListener('DOMContentLoaded', () => {
    // --- Theme Toggle Logic ---
    const themeContainer = document.getElementById('themeContainer'); // Container if needed for styling
    const themeToggleBtn = document.getElementById('themeToggle');
    const themeLabel = document.getElementById('themeLabel');
    const toggleIcon = themeToggleBtn.querySelector('i');

    // Check localStorage for saved theme. 
    // Default is light (no 'dark-theme' class).
    const currentTheme = localStorage.getItem('theme');

    function updateThemeUI(isDark) {
        if (isDark) {
            document.body.classList.add('dark-theme');
            toggleIcon.classList.remove('fa-moon');
            toggleIcon.classList.add('fa-sun');
            themeLabel.textContent = "Light Mode";
        } else {
            document.body.classList.remove('dark-theme');
            toggleIcon.classList.remove('fa-sun');
            toggleIcon.classList.add('fa-moon');
            themeLabel.textContent = "Dark Mode";
        }
    }

    if (currentTheme === 'dark') {
        updateThemeUI(true);
    } else {
        // Explicitly set UI for default light mode to ensure text is correct
        updateThemeUI(false);
    }

    themeToggleBtn.addEventListener('click', () => {
        const isDarkNow = document.body.classList.toggle('dark-theme'); // This toggles the class first

        // However, we want to sync our UI helper with the new state. 
        // If classList toggle returned true, we ARE now dark.
        // Wait, classList.toggle returns true if added, false if removed.
        const isDark = document.body.classList.contains('dark-theme');

        updateThemeUI(isDark);
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
    });


    // --- Core Application Logic ---
    const latInput = document.getElementById('latInput');
    const lonInput = document.getElementById('lonInput');
    const updateBtn = document.getElementById('updateBtn');
    const trainBtn = document.getElementById('trainBtn');
    const trainStatus = document.getElementById('trainStatus');
    const liveLocBtn = document.getElementById('liveLocBtn');

    // Dropdowns & Title
    const timeframeSelect = document.getElementById('timeframe');
    const energyTypeSelect = document.getElementById('energyType');
    const forecastTitle = document.getElementById('forecastTitle');

    // Outputs
    const solarOutput = document.getElementById('solarOutput');
    const windOutput = document.getElementById('windOutput');
    const totalOutput = document.getElementById('totalOutput');
    const currentTemp = document.getElementById('currentTemp');
    const weatherDesc = document.getElementById('weatherDesc');

    // Chart
    const ctx = document.getElementById('forecastChart').getContext('2d');
    let forecastChart;
    let currentForecastData = [];

    async function fetchPrediction() {
        const lat = latInput.value;
        const lon = lonInput.value;
        const days = timeframeSelect.value; // Get selected days

        // Show loading state
        weatherDesc.innerText = "Updating...";

        try {
            const response = await fetch('/api/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lat: lat, lon: lon, days: days })
            });
            const data = await response.json();

            if (data.error) {
                alert("Error: " + data.error);
                weatherDesc.innerText = "Error";
                return;
            }

            // Update global data
            currentForecastData = data.prediction;
            updateDashboard(data);

        } catch (error) {
            console.error("Error fetching prediction:", error);
            weatherDesc.innerText = "Network Error";
        }
    }

    function updateDashboard(data) {
        // Current Weather
        currentTemp.innerText = `${Number(data.current_weather.temperature).toFixed(2)}°C`;
        weatherDesc.innerText = "Wind Speed: " + Number(data.current_weather.wind_speed).toFixed(2) + " km/h";

        // Update Current Output Display (using first prediction point)
        const currentPred = data.prediction[0];
        if (currentPred) {
            solarOutput.innerText = `${currentPred.predicted_solar.toFixed(2)} kW`;
            windOutput.innerText = `${currentPred.predicted_wind.toFixed(2)} kW`;
            totalOutput.innerText = `${currentPred.predicted_total.toFixed(2)} kW`;
        }

        renderChart();
    }

    function renderChart() {
        if (!currentForecastData || currentForecastData.length === 0) return;

        const selectedType = energyTypeSelect.value;
        const displayData = currentForecastData;

        // Prepare labels
        const labels = displayData.map(p => {
            const date = new Date(p.date);
            // If more than 1 day view, show date
            if (timeframeSelect.value > 1) {
                return date.toLocaleDateString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
            }
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        });

        let datasets = [];

        // Common dataset properties
        const commonProps = {
            borderWidth: 2,
            fill: true,
            tension: 0.4,
            pointRadius: timeframeSelect.value > 1 ? 0 : 3, // Reduce points for longer timeframes
            pointHoverRadius: 4
        };

        if (selectedType === 'solar') {
            datasets.push({
                ...commonProps,
                label: 'Solar Output (kW)',
                data: displayData.map(p => p.predicted_solar),
                borderColor: '#ffc107',
                backgroundColor: 'rgba(255, 193, 7, 0.2)'
            });
        } else if (selectedType === 'wind') {
            datasets.push({
                ...commonProps,
                label: 'Wind Output (kW)',
                data: displayData.map(p => p.predicted_wind),
                borderColor: '#0dcaf0',
                backgroundColor: 'rgba(13, 202, 240, 0.2)'
            });
        } else {
            // Total: Show Solar and Wind (or Total) - Android app shows Solar and Wind separately on "Total" view
            // let's match Android app behavior:
            datasets.push({
                ...commonProps,
                label: 'Solar (kW)',
                data: displayData.map(p => p.predicted_solar),
                borderColor: '#ffc107',
                backgroundColor: 'rgba(255, 193, 7, 0.2)',
                fill: true
            });
            datasets.push({
                ...commonProps,
                label: 'Wind (kW)',
                data: displayData.map(p => p.predicted_wind),
                borderColor: '#0dcaf0',
                backgroundColor: 'rgba(13, 202, 240, 0.2)',
                fill: true
            });
            // Note: Android code shows Solar and Wind layers, not the "Total" sum line.
            // The website originally showed Total, Solar, Wind lines.
            // Responsive to "Total Energy Output" -> Android app shows individual components stacked?
            // "Total Energy Output" usually implies the sum. 
            // The Android code:
            /*
            datasets.push({ label: 'Solar Output (kW)', ... });
            datasets.push({ label: 'Wind Output (kW)', ... });
            */
            // It pushes TWO datasets. So it shows both lines.

            // I will also add the Total line because the website had it and it's useful.
            // Actually, the user said "look like how it was before... use android_app version".
            // Android app DOES NOT show the total sum line in the graph, just the components.
            // I will stick to matching the Android app logic which pushes 2 datasets for 'total' view.
        }

        // However, adding a Total line is often better.
        // Let's stick to the Android app logic strictly as requested.

        // Wait, I should double check Android code.
        // Lines 231-252 in Android main.js pushes Solar then Wind.
        // It does NOT push a "Total" line.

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
                        position: 'top',
                        labels: {
                            // Use CSS variable if possible, or update dynamically.
                            // Since we have a theme toggle, we need to be careful.
                            // We'll update color in the observer. Default to current computed.
                            color: getComputedStyle(document.body).getPropertyValue('--text-color').trim()
                        }
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(255, 255, 255, 0.1)'
                        },
                        ticks: {
                            color: getComputedStyle(document.body).getPropertyValue('--text-muted').trim()
                        }
                    },
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: getComputedStyle(document.body).getPropertyValue('--text-muted').trim(),
                            maxTicksLimit: 8
                        }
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

    // Update chart colors on theme toggle
    const observer = new MutationObserver(() => {
        if (forecastChart) {
            const textColor = getComputedStyle(document.body).getPropertyValue('--text-color').trim();
            const textMuted = getComputedStyle(document.body).getPropertyValue('--text-muted').trim();

            forecastChart.options.plugins.legend.labels.color = textColor;
            forecastChart.options.scales.y.ticks.color = textMuted;
            forecastChart.options.scales.x.ticks.color = textMuted;
            forecastChart.update();
        }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // Event Listeners
    updateBtn.addEventListener('click', fetchPrediction);

    // Dropdown Listeners
    energyTypeSelect.addEventListener('change', renderChart);

    timeframeSelect.addEventListener('change', () => {
        const days = timeframeSelect.value;
        if (days == 1) {
            forecastTitle.textContent = "Daily Prediction";
        } else if (days == 7) {
            forecastTitle.textContent = "Weekly Prediction";
        } else if (days == 30) {
            forecastTitle.textContent = "Monthly Prediction";
        }
        fetchPrediction();
    });

    liveLocBtn.addEventListener('click', () => {
        if (navigator.geolocation) {
            liveLocBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Locating...';
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    latInput.value = position.coords.latitude.toFixed(2);
                    lonInput.value = position.coords.longitude.toFixed(2);
                    liveLocBtn.innerHTML = '<i class="fas fa-crosshairs"></i> Live';
                    fetchPrediction();
                },
                (error) => {
                    alert("Location access denied or unavailable.");
                    liveLocBtn.innerHTML = '<i class="fas fa-crosshairs"></i> Live';
                }
            );
        } else {
            alert("Geolocation is not supported by this browser.");
        }
    });

    trainBtn.addEventListener('click', async () => {
        trainBtn.disabled = true;
        trainBtn.innerHTML = '<i class="fas fa-cog fa-spin me-2"></i>Training...';
        trainStatus.innerText = "Training model (this may take a few seconds)...";

        try {
            const response = await fetch('/api/train', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lat: latInput.value, lon: lonInput.value })
            });
            const data = await response.json();

            if (data.status === 'success') {
                trainStatus.innerText = "Model trained successfully!";
                fetchPrediction();
            } else {
                trainStatus.innerText = "Training failed: " + (data.error || "Unknown error");
            }
        } catch (e) {
            trainStatus.innerText = "Error triggering training.";
        } finally {
            trainBtn.disabled = false;
            trainBtn.innerHTML = '<i class="fas fa-brain me-2"></i>Train Model';
        }
    });

    // Initial Load
    fetchPrediction();
});