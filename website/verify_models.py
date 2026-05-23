from models import EnergyModel
import numpy as np
import os

def test_models():
    print("Testing Model Training...")
    model = EnergyModel()
    
    # Test LR
    print("Training Linear Regression...")
    X = np.random.rand(100, 4)
    y = np.random.rand(100)
    model.train_linear_regression(X, y)
    print("LR trained successfully.")
    
    # Test LSTM
    print("Training LSTM...")
    X_lstm = np.random.rand(10, 24, 4)
    y_lstm = np.random.rand(10)
    model.train_lstm(X_lstm, y_lstm)
    print("LSTM trained successfully.")
    
    # Test Save
    print("Saving models...")
    model.save_models()
    print("Models saved.")
    
    # Test Load
    print("Loading models...")
    model.load_models()
    print("Models loaded.")
    
    print("Verification Complete!")

if __name__ == "__main__":
    test_models()
