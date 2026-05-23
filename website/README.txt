HOW TO RUN THIS WEBSITE
=======================

1. INSTALL PYTHON
-----------------
Ensure you have Python installed on your computer.
Download it from: https://www.python.org/downloads/
*IMPORTANT*: During installation, check the box that says "Add Python to PATH".

2. OPEN TERMINAL
----------------
Open the folder containing these files.
Right-click in the empty space and verify if there is an option like "Open in Terminal", "Open PowerShell window here", or "Open Command Prompt here".
If not, press the Windows key, type "cmd", open Command Prompt, and use the `cd` command to navigate to this folder.
Example: `cd C:\Users\YourName\Downloads\website_folder`

3. INSTALL DEPENDENCIES
-----------------------
Type the following command in the terminal and press Enter:

    pip install -r requirements.txt

This will install all the necessary libraries (Flask, Pandas, TensorFlow, etc.).
Note: This might take a few minutes as some libraries are large.

4. RUN THE APP
--------------
Once the installation is complete, type the following command and press Enter:

    python app.py

5. VIEW THE WEBSITE
-------------------
You should see a message saying "Running on http://127.0.0.1:5000".
Open your web browser (Chrome, Firefox, Edge, etc.) and go to:

    http://127.0.0.1:5000

The website should now be working on your PC.
