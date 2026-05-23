from flask import Flask, render_template, jsonify, request
import pandas as pd
import numpy as np
from weather_service import WeatherService
from models import EnergyModel
from utils import simulate_energy_output, preprocess_data_for_lstm
from datetime import datetime, timedelta

app = Flask(__name__)

# Initialize services
weather_service = WeatherService()
energy_model = EnergyModel()
# Load models if they exist
try:
    energy_model.load_models()
except:
    print("No models found. Please train first.")

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/current-weather', methods=['GET'])
def get_current_weather():
    lat = request.args.get('lat', default=-10.60, type=float)
    lon = request.args.get('lon', default=34.10, type=float)
    
    try:
        weather = weather_service.get_current_weather(lat, lon)
        
        # Simulate current output
        cloud_cover = weather.get('cloud_cover', 0)
        wind_speed = weather.get('wind_speed', 0)
        
        # Simple simulation for current moment
        sunlight_factor = (100 - cloud_cover) / 100.0
        wind_factor = min(wind_speed / 15.0, 1.0)
        
        solar_output = sunlight_factor * 50
        wind_output = wind_factor * 50
        total_output = solar_output + wind_output
        
        weather['energy_output'] = round(total_output, 2)
        weather['solar_output'] = round(solar_output, 2)
        weather['wind_output'] = round(wind_output, 2)
        
        return jsonify(weather)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

def generate_forecast_logic(lat, lon, days=1):
    # Get forecast for requested days
    forecast_df = weather_service.get_forecast_weather(lat, lon, days=days)
    
    # Get last 24 hours of history for LSTM context (use yesterday as end to avoid future dates)
    end_date = (datetime.now() - timedelta(days=1)).date()
    start_date = end_date - timedelta(days=2) 
    history_df = weather_service.get_historical_weather(lat, lon, start_date, end_date)
    history_df = history_df.tail(24)
    
    features = ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'cloud_cover']
    
    # Check if LSTM models are loaded
    if hasattr(energy_model, 'lstm_solar') and energy_model.lstm_solar:
        try:
            combined_df = pd.concat([history_df[features], forecast_df[features]], axis=0)
            combined_values = combined_df.values
            
            X_lstm = []
            start_idx = len(history_df)
            
            for i in range(len(forecast_df)):
                window = combined_values[start_idx + i - 24 : start_idx + i]
                if len(window) == 24:
                    X_lstm.append(window)
            
            X_lstm = np.array(X_lstm)
            
            if len(X_lstm) > 0:
                solar_pred, wind_pred = energy_model.predict_lstm(X_lstm)
                
                forecast_df['predicted_solar'] = solar_pred.flatten().clip(min=0)
                forecast_df['predicted_wind'] = wind_pred.flatten().clip(min=0)
                forecast_df['predicted_total'] = forecast_df['predicted_solar'] + forecast_df['predicted_wind']
            else:
                # Fallback
                sim_results = simulate_energy_output(forecast_df)
                forecast_df['predicted_solar'] = sim_results['solar_output']
                forecast_df['predicted_wind'] = sim_results['wind_output']
                forecast_df['predicted_total'] = sim_results['total_output']
        except Exception as lstm_error:
            print(f"LSTM prediction failed: {lstm_error}, falling back to LR/Simulation")
            # Fallback to LR or simulation
            if hasattr(energy_model, 'lr_solar') and energy_model.lr_solar:
                X_lr = forecast_df[features].values
                solar_pred, wind_pred = energy_model.predict_lr(X_lr)
                
                forecast_df['predicted_solar'] = solar_pred.clip(min=0)
                forecast_df['predicted_wind'] = wind_pred.clip(min=0)
                forecast_df['predicted_total'] = forecast_df['predicted_solar'] + forecast_df['predicted_wind']
            else:
                sim_results = simulate_energy_output(forecast_df)
                forecast_df['predicted_solar'] = sim_results['solar_output']
                forecast_df['predicted_wind'] = sim_results['wind_output']
                forecast_df['predicted_total'] = sim_results['total_output']

    elif hasattr(energy_model, 'lr_solar') and energy_model.lr_solar:
        # Fallback to LR
        X_lr = forecast_df[features].values
        solar_pred, wind_pred = energy_model.predict_lr(X_lr)
        
        forecast_df['predicted_solar'] = solar_pred.clip(min=0)
        forecast_df['predicted_wind'] = wind_pred.clip(min=0)
        forecast_df['predicted_total'] = forecast_df['predicted_solar'] + forecast_df['predicted_wind']
    else:
        # Fallback to simulation
        sim_results = simulate_energy_output(forecast_df)
        forecast_df['predicted_solar'] = sim_results['solar_output']
        forecast_df['predicted_wind'] = sim_results['wind_output']
        forecast_df['predicted_total'] = sim_results['total_output']
        
    forecast_df['date'] = forecast_df['date'].dt.strftime('%Y-%m-%d %H:%M:%S')
    return forecast_df.to_dict(orient='records')

@app.route('/api/forecast', methods=['GET'])
def get_forecast():
    lat = request.args.get('lat', default=-10.60, type=float)
    lon = request.args.get('lon', default=34.10, type=float)
    days = request.args.get('days', default=1, type=int)
    
    try:
        data = generate_forecast_logic(lat, lon, days)
        return jsonify(data)
    except Exception as e:
        print(f"Error in /api/forecast: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/train', methods=['POST'])
def train_model():
    data = request.get_json() or {}
    lat = data.get('lat', -10.60)
    lon = data.get('lon', 34.10)
    
    try:
        # Get historical data up to yesterday (archive API only has past data)
        end_date = (datetime.now() - timedelta(days=1)).date()
        start_date = end_date - timedelta(days=30)
        
        historical_df = weather_service.get_historical_weather(lat, lon, start_date, end_date)
        
        # Get today's forecast to include current conditions (forecast API has hourly data for today)
        today_forecast_df = weather_service.get_forecast_weather(lat, lon, days=1)
        
        # Combine historical and today's data for complete picture
        df = pd.concat([historical_df, today_forecast_df], axis=0, ignore_index=True)
        
        # Simulate target
        sim_results = simulate_energy_output(df)
        df['solar_output'] = sim_results['solar_output']
        df['wind_output'] = sim_results['wind_output']
        
        # Prepare data for LR
        features = ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'cloud_cover']
        X_lr = df[features].values
        y_solar = df['solar_output'].values
        y_wind = df['wind_output'].values
        
        energy_model.train_linear_regression(X_lr, y_solar, y_wind)
        
        # Prepare data for LSTM: Use ONLY features for X, separate logic for y
        X_data = df[features].values
        
        # Solar
        y_solar_full = df['solar_output'].values
        X_lstm_s, y_lstm_s = preprocess_data_for_lstm(X_data, y_solar_full, n_steps=24)
        
        # Wind
        y_wind_full = df['wind_output'].values
        X_lstm_w, y_lstm_w = preprocess_data_for_lstm(X_data, y_wind_full, n_steps=24)
        
        if len(X_lstm_s) > 0:
            energy_model.train_lstm(X_lstm_s, y_lstm_s, y_lstm_w) # Pass both targets to the new train_lstm
            
        energy_model.save_models()
        
        return jsonify({"status": "success", "message": "Models trained successfully"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/predict', methods=['POST'])
def predict_energy():
    try:
        data = request.get_json() or {}
        lat = data.get('lat', -10.60)
        lon = data.get('lon', 34.10)
        
        days = data.get('days', 1)
        
        # Fix types if they came in as strings
        lat = float(lat)
        lon = float(lon)
        days = int(days)
        
        result = generate_forecast_logic(lat, lon, days=days)
        # Fetch real current weather data
        weather = weather_service.get_current_weather(lat, lon)
        
        return jsonify({
            "current_weather": weather,
            "prediction": result
        })
        
    except Exception as e:
         return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True)
