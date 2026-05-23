import pandas as pd
import numpy as np

def simulate_energy_output(weather_df):
    """
    Simulates energy output based on weather data.
    Formula: Energy = (Sunlight * Efficiency) + (WindSpeed * Efficiency)
    This is a simplified placeholder for demonstration.
    """
    # Constants for simulation
    SOLAR_CAPACITY = 50  # kW
    WIND_CAPACITY = 50   # kW
    
    # Invert cloud cover to get "sunlight" (0-100 scale)
    sunlight_factor = (100 - weather_df['cloud_cover']) / 100.0
    
    # Wind efficiency curve (simplified: linear up to cut-off)
    # Assuming max power at 15 m/s
    wind_factor = weather_df['wind_speed_10m'] / 15.0
    wind_factor = wind_factor.clip(upper=1.0)
    
    # Calculate output
    solar_output = sunlight_factor * SOLAR_CAPACITY
    wind_output = wind_factor * WIND_CAPACITY
    
    # Add some random noise for realism
    noise = np.random.normal(0, 2, len(weather_df))
    
    # Create DataFrame for results
    results = pd.DataFrame(index=weather_df.index)
    results['solar_output'] = (solar_output + noise/2).clip(lower=0)
    results['wind_output'] = (wind_output + noise/2).clip(lower=0)
    results['total_output'] = results['solar_output'] + results['wind_output']
    
    return results

def preprocess_data_for_lstm(features, target, n_steps):
    """
    Prepares data for LSTM model (sequences).
    features: Numpy array of input features (X)
    target: Numpy array of target values (y)
    n_steps: Number of time steps in each sequence
    """
    X, y = [], []
    # Ensure lengths match
    min_len = min(len(features), len(target))
    
    for i in range(min_len - n_steps):
        X.append(features[i:i+n_steps])
        y.append(target[i+n_steps])
             
    return np.array(X), np.array(y)
