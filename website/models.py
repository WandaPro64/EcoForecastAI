import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
import tensorflow as tf
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense
import joblib
import os

class EnergyModel:
    def __init__(self):
        self.lr_solar = None
        self.lr_wind = None
        self.lstm_solar = None
        self.lstm_wind = None
        self.model_dir = 'models'
        os.makedirs(self.model_dir, exist_ok=True)

    def train_linear_regression(self, X, y_solar, y_wind):
        """
        Trains the Linear Regression models for Solar and Wind.
        """
        self.lr_solar = LinearRegression()
        self.lr_solar.fit(X, y_solar)
        
        self.lr_wind = LinearRegression()
        self.lr_wind.fit(X, y_wind)

    def train_lstm(self, X, y_solar, y_wind):
        """
        Trains the LSTM models for Solar and Wind.
        """
        n_steps = X.shape[1]
        n_features = X.shape[2]
        
        # Solar LSTM
        self.lstm_solar = Sequential([
            LSTM(50, activation='relu', input_shape=(n_steps, n_features)),
            Dense(1)
        ])
        self.lstm_solar.compile(optimizer='adam', loss='mse')
        self.lstm_solar.fit(X, y_solar, epochs=20, verbose=0)
        
        # Wind LSTM
        self.lstm_wind = Sequential([
            LSTM(50, activation='relu', input_shape=(n_steps, n_features)),
            Dense(1)
        ])
        self.lstm_wind.compile(optimizer='adam', loss='mse')
        self.lstm_wind.fit(X, y_wind, epochs=20, verbose=0)

    def predict_lr(self, X):
        """
        Predicts using Linear Regression models.
        Returns: solar_pred, wind_pred
        """
        solar_pred = self.lr_solar.predict(X)
        wind_pred = self.lr_wind.predict(X)
        return solar_pred, wind_pred

    def predict_lstm(self, X):
        """
        Predicts using LSTM models.
        Returns: solar_pred, wind_pred
        """
        solar_pred = self.lstm_solar.predict(X)
        wind_pred = self.lstm_wind.predict(X)
        return solar_pred, wind_pred

    def save_models(self):
        """
        Saves models to the 'models' directory.
        """
        if self.lr_solar: joblib.dump(self.lr_solar, os.path.join(self.model_dir, 'lr_solar.pkl'))
        if self.lr_wind: joblib.dump(self.lr_wind, os.path.join(self.model_dir, 'lr_wind.pkl'))
        
        if self.lstm_solar: self.lstm_solar.save(os.path.join(self.model_dir, 'lstm_solar.keras'))
        if self.lstm_wind: self.lstm_wind.save(os.path.join(self.model_dir, 'lstm_wind.keras'))

    def load_models(self):
        """
        Loads models from the 'models' directory.
        """
        try:
            if os.path.exists(os.path.join(self.model_dir, 'lr_solar.pkl')):
                self.lr_solar = joblib.load(os.path.join(self.model_dir, 'lr_solar.pkl'))
            if os.path.exists(os.path.join(self.model_dir, 'lr_wind.pkl')):
                self.lr_wind = joblib.load(os.path.join(self.model_dir, 'lr_wind.pkl'))
                
            if os.path.exists(os.path.join(self.model_dir, 'lstm_solar.keras')):
                self.lstm_solar = tf.keras.models.load_model(os.path.join(self.model_dir, 'lstm_solar.keras'))
            if os.path.exists(os.path.join(self.model_dir, 'lstm_wind.keras')):
                self.lstm_wind = tf.keras.models.load_model(os.path.join(self.model_dir, 'lstm_wind.keras'))
        except Exception as e:
            print(f"Error loading models: {e}")
