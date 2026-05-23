import openmeteo_requests
import requests_cache
import pandas as pd
from retry_requests import retry

class WeatherService:
    def __init__(self):
        # Setup the Open-Meteo API client with cache and retry on error
        cache_session = requests_cache.CachedSession('.cache', expire_after=3600)
        retry_session = retry(cache_session, retries=5, backoff_factor=0.2)
        self.openmeteo = openmeteo_requests.Client(session=retry_session)
        self.url = "https://api.open-meteo.com/v1/forecast"
        self.archive_url = "https://archive-api.open-meteo.com/v1/archive"

    def get_current_weather(self, latitude, longitude):
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "current": ["temperature_2m", "relative_humidity_2m", "is_day", "precipitation", "rain", "showers", "snowfall", "weather_code", "cloud_cover", "pressure_msl", "surface_pressure", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m"],
            "timezone": "auto"
        }
        responses = self.openmeteo.weather_api(self.url, params=params)
        response = responses[0]
        current = response.Current()
        
        return {
            "temperature": current.Variables(0).Value(),
            "humidity": current.Variables(1).Value(),
            "is_day": current.Variables(2).Value(),
            "precipitation": current.Variables(3).Value(),
            "cloud_cover": current.Variables(8).Value(),
            "wind_speed": current.Variables(11).Value(),
            "wind_direction": current.Variables(12).Value(),
            "time": current.Time()
        }

    def get_historical_weather(self, latitude, longitude, start_date, end_date):
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "start_date": start_date,
            "end_date": end_date,
            "hourly": ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature", "precipitation", "rain", "snowfall", "weather_code", "pressure_msl", "surface_pressure", "cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "et0_fao_evapotranspiration", "vapor_pressure_deficit", "wind_speed_10m", "wind_speed_100m", "wind_direction_10m", "wind_direction_100m", "wind_gusts_10m", "soil_temperature_0_to_7cm", "soil_temperature_7_to_28cm", "soil_temperature_28_to_100cm", "soil_moisture_0_to_7cm", "soil_moisture_7_to_28cm", "soil_moisture_28_to_100cm"],
            "timezone": "auto"
        }
        responses = self.openmeteo.weather_api(self.archive_url, params=params)
        response = responses[0]
        hourly = response.Hourly()
        
        hourly_data = {"date": pd.date_range(
            start=pd.to_datetime(hourly.Time(), unit="s", utc=True),
            end=pd.to_datetime(hourly.TimeEnd(), unit="s", utc=True),
            freq=pd.Timedelta(seconds=hourly.Interval()),
            inclusive="left"
        )}
        
        hourly_data["temperature_2m"] = hourly.Variables(0).ValuesAsNumpy()
        hourly_data["relative_humidity_2m"] = hourly.Variables(1).ValuesAsNumpy()
        hourly_data["wind_speed_10m"] = hourly.Variables(16).ValuesAsNumpy()
        hourly_data["cloud_cover"] = hourly.Variables(10).ValuesAsNumpy()
        
        df = pd.DataFrame(data=hourly_data)
        return df

    def get_forecast_weather(self, latitude, longitude, days=3):
        # Open-Meteo free tier limit is 16 days
        api_days = min(days, 16)
        
        params = {
            "latitude": latitude,
            "longitude": longitude,
            "hourly": ["temperature_2m", "relative_humidity_2m", "dew_point_2m", "apparent_temperature", "precipitation", "rain", "showers", "snowfall", "weather_code", "pressure_msl", "surface_pressure", "cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high", "visibility", "evapotranspiration", "et0_fao_evapotranspiration", "vapor_pressure_deficit", "wind_speed_10m", "wind_speed_80m", "wind_speed_120m", "wind_speed_180m", "wind_direction_10m", "wind_direction_80m", "wind_direction_120m", "wind_direction_180m", "wind_gusts_10m", "temperature_80m", "temperature_120m", "temperature_180m", "soil_temperature_0cm", "soil_temperature_6cm", "soil_temperature_18cm", "soil_temperature_54cm", "soil_moisture_0_to_1cm", "soil_moisture_1_to_3cm", "soil_moisture_3_to_9cm", "soil_moisture_9_to_27cm", "soil_moisture_27_to_81cm"],
            "forecast_days": api_days,
            "timezone": "auto"
        }
        responses = self.openmeteo.weather_api(self.url, params=params)
        response = responses[0]
        hourly = response.Hourly()
        
        hourly_data = {"date": pd.date_range(
            start=pd.to_datetime(hourly.Time(), unit="s", utc=True),
            end=pd.to_datetime(hourly.TimeEnd(), unit="s", utc=True),
            freq=pd.Timedelta(seconds=hourly.Interval()),
            inclusive="left"
        )}
        
        hourly_data["temperature_2m"] = hourly.Variables(0).ValuesAsNumpy()
        hourly_data["relative_humidity_2m"] = hourly.Variables(1).ValuesAsNumpy()
        hourly_data["wind_speed_10m"] = hourly.Variables(19).ValuesAsNumpy()
        hourly_data["cloud_cover"] = hourly.Variables(11).ValuesAsNumpy()
        
        df = pd.DataFrame(data=hourly_data)
        
        # Extrapolate if requested days > api_days
        if days > api_days:
            last_day_data = df.tail(24).copy()
            current_last_date = df['date'].iloc[-1]
            
            extra_days = days - api_days
            new_rows = []
            
            for i in range(extra_days):
                # Repeat last day's pattern for next day
                next_day_data = last_day_data.copy()
                next_day_data['date'] = next_day_data['date'] + pd.Timedelta(days=i+1)
                new_rows.append(next_day_data)
            
            if new_rows:
                df = pd.concat([df] + new_rows, ignore_index=True)
                
        return df
