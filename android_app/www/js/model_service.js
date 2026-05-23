
class EnergyModelService {
    constructor() {
        this.model = null;
        this.modelName = 'energy_lstm_model';
        this.isTraining = false;
    }

    async loadModel() {
        try {
            this.model = await tf.loadLayersModel(`indexeddb://${this.modelName}`);
            console.log('Model loaded from IndexedDB');
            return true;
        } catch (e) {
            console.log('No saved model found');
            return false;
        }
    }

    simulateEnergyOutput(weatherData) {
        // Ported from utils.py
        const cloudCover = weatherData.cloud_cover || 0;
        const windSpeed = weatherData.wind_speed_10m || 0;

        const sunlightFactor = (100 - cloudCover) / 100.0;
        const windFactor = Math.min(windSpeed / 15.0, 1.0);

        const solarOutput = sunlightFactor * 50;
        const windOutput = windFactor * 50;

        // Add slight noise for realism (optional, keeping it simple for now or matching python)
        // Python had: noise = np.random.normal(0, 2, len(weather_df))
        // We'll skip noise for cleaner predictions or add small random if needed.
        // Let's add small noise to match "simulation" feel if requested, but for training data generation it's better to be consistent?
        // Python utils.py adds noise. Let's add a little bit.
        const noise = (Math.random() - 0.5) * 4; // -2 to +2

        return {
            solar_output: Math.max(0, parseFloat((solarOutput + noise / 2).toFixed(2))),
            wind_output: Math.max(0, parseFloat((windOutput + noise / 2).toFixed(2))),
            total_output: Math.max(0, parseFloat((solarOutput + windOutput + noise).toFixed(2)))
        };
    }

    async fetchHistoricalData(lat, lon) {
        // Fetch last 30 days
        const endDate = new Date();
        endDate.setDate(endDate.getDate() - 1); // Yesterday
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 31);

        const endStr = endDate.toISOString().split('T')[0];
        const startStr = startDate.toISOString().split('T')[0];

        const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${startStr}&end_date=${endStr}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&timezone=auto`;

        const response = await fetch(url);
        const data = await response.json();
        return data.hourly;
    }

    prepareTensors(hourlyData, nSteps = 24) {
        const features = [];
        const targets = [];

        // hourlyData is object with arrays: { temperature_2m: [], ... }
        const len = hourlyData.time.length;

        for (let i = 0; i < len; i++) {
            const weatherItem = {
                cloud_cover: hourlyData.cloud_cover[i],
                wind_speed_10m: hourlyData.wind_speed_10m[i]
            };
            const output = this.simulateEnergyOutput(weatherItem);

            features.push([
                hourlyData.temperature_2m[i],
                hourlyData.relative_humidity_2m[i],
                hourlyData.wind_speed_10m[i],
                hourlyData.cloud_cover[i]
            ]);

            // We predict total output for simplicity in this demo, or we can have 2 outputs.
            // Python model had separate models or multi-output.
            // Let's train one model for Total Output to keep it lightweight for mobile.
            // Or we can do 2 outputs: [solar, wind]
            targets.push([output.solar_output, output.wind_output]);
        }

        const X = [];
        const y = [];

        for (let i = 0; i < features.length - nSteps; i++) {
            X.push(features.slice(i, i + nSteps));
            y.push(targets[i + nSteps]);
        }

        return {
            xs: tf.tensor3d(X, [X.length, nSteps, 4]),
            ys: tf.tensor2d(y, [y.length, 2])
        };
    }

    async trainModel(lat, lon, onProgress) {
        if (this.isTraining) return;
        this.isTraining = true;

        try {
            if (onProgress) onProgress("Fetching data...");
            const hourlyData = await this.fetchHistoricalData(lat, lon);

            if (onProgress) onProgress("Preparing data...");
            const { xs, ys } = this.prepareTensors(hourlyData);

            // Define Model
            const model = tf.sequential();
            model.add(tf.layers.lstm({
                units: 50,
                activation: 'relu',
                inputShape: [24, 4], // 24 steps, 4 features
                returnSequences: false
            }));
            model.add(tf.layers.dense({ units: 2 })); // Solar and Wind

            model.compile({ optimizer: 'adam', loss: 'meanSquaredError' });

            if (onProgress) onProgress("Training...");

            await model.fit(xs, ys, {
                epochs: 20,
                batchSize: 32,
                callbacks: {
                    onEpochEnd: (epoch, logs) => {
                        if (onProgress) onProgress(`Epoch ${epoch + 1}/20 - Loss: ${logs.loss.toFixed(4)}`);
                    }
                }
            });

            await model.save(`indexeddb://${this.modelName}`);
            this.model = model;

            // Cleanup
            xs.dispose();
            ys.dispose();

            if (onProgress) onProgress("Training Complete!");
            return true;

        } catch (error) {
            console.error("Training error:", error);
            throw error;
        } finally {
            this.isTraining = false;
        }
    }

    async predict(forecastHourly, historyHourly) {
        if (!this.model) {
            await this.loadModel();
            if (!this.model) return null; // Fallback to sim
        }

        // We need 24 hours of history for the first prediction
        // Combine history and forecast
        // This part is tricky on client side if we don't have continuous data.
        // For simplicity, we might just use the first 24 hours of the *forecast* (if available) 
        // or we need to fetch recent history every time.
        // Let's assume we fetch enough past data or just use what we have.

        // Better approach for this demo: 
        // If we don't have history, we can't use LSTM properly for the first 24h.
        // But we can just use the simulation for the first 24h and then switch to LSTM?
        // Or just fetch 1 day of history + forecast.

        // Let's assume the caller provides enough context or we fetch it.
        // For now, let's just return null to fallback to simulation if data is insufficient,
        // effectively implementing a "hybrid" approach.

        return null; // Placeholder, actual implementation needs data stitching
    }

    // Simplified predict for the demo that fetches its own context if needed
    async generatePredictions(lat, lon, forecastData) {
        if (!this.model) {
            const loaded = await this.loadModel();
            if (!loaded) return null;
        }

        try {
            // Fetch last 24h history for context
            const endDate = new Date();
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - 2); // Go back 2 days to be safe

            const endStr = endDate.toISOString().split('T')[0];
            const startStr = startDate.toISOString().split('T')[0];

            const histUrl = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${startStr}&end_date=${endStr}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&timezone=auto`;

            const response = await fetch(histUrl);
            const histData = await response.json();

            // Stitch data
            // We need to construct a continuous sequence of [temp, hum, wind, cloud]
            // History end -> Forecast start

            let combined = [];

            // Add history
            for (let i = 0; i < histData.hourly.time.length; i++) {
                combined.push([
                    histData.hourly.temperature_2m[i],
                    histData.hourly.relative_humidity_2m[i],
                    histData.hourly.wind_speed_10m[i],
                    histData.hourly.cloud_cover[i]
                ]);
            }

            // Add forecast
            // forecastData is array of objects from main.js: { temperature_2m, ... }
            // We need to make sure we don't duplicate or have gaps.
            // For simplicity, let's just append.

            const predictions = [];

            // We need the last 24 steps from history to predict the first forecast step
            let currentWindow = combined.slice(-24);

            for (let i = 0; i < forecastData.length; i++) {
                const fItem = forecastData[i];
                const featureVector = [
                    fItem.temperature_2m,
                    fItem.relative_humidity_2m,
                    fItem.wind_speed_10m,
                    fItem.cloud_cover
                ];

                if (currentWindow.length === 24) {
                    const input = tf.tensor3d([currentWindow], [1, 24, 4]);
                    const prediction = this.model.predict(input);
                    const values = await prediction.data(); // [solar, wind]

                    predictions.push({
                        solar: Math.max(0, values[0]),
                        wind: Math.max(0, values[1])
                    });

                    input.dispose();
                    prediction.dispose();

                    // Slide window: remove first, add current featureVector
                    // Note: In a real autoregressive model, we might use the *predicted* output as input if it was a feature.
                    // But here features are weather (exogenous), so we just slide the weather window.
                    currentWindow.shift();
                    currentWindow.push(featureVector);
                } else {
                    predictions.push(null); // Should not happen if history fetch works
                }
            }

            return predictions;

        } catch (e) {
            console.error("Prediction error:", e);
            return null;
        }
    }
}
