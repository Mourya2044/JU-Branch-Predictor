# JU Branch Predictor & Cutoff Explorer

JU Branch Predictor is a modern web application designed to guide Jadavpur University (JU) engineering aspirants in exploring admissions cutoffs and predicting their branch match chances.

It combines an ML-based prediction engine (FastAPI backend) with a premium, high-fidelity user interface (Vite + React frontend) featuring a complete, dynamically filterable WBJEE Cutoff Explorer.

---

## Repository Architecture

- **`/backend`**: FastAPI Python server that loads WBJEE datasets, performs statistical probability forecasts, and hosts REST API endpoints.
- **`/frontend`**: React client application built with Vite and vanilla CSS. It handles prediction queries and renders a table-based data explorer with client-side filters, search, and pagination.

---

## Prerequisites

Before starting, make sure you have the following installed on your machine:
- **Python** (version 3.8 or higher)
- **Node.js** (version 18 or higher)
- **npm** (usually packaged with Node.js)

---

## Setup & Startup Instructions

To get the application up and running locally, follow these steps:

### 1. Start the Backend Server

The backend runs on Python using FastAPI and Uvicorn on port `8000`.

1. Open your terminal and navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Install the required Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Run the FastAPI development server:
   ```bash
   python main.py
   ```
   The backend API will start running at **`http://localhost:8000`**.

### 2. Start the Frontend Dev Server

The frontend runs on React + Vite and proxies API requests to the backend server.

1. Open a new terminal window and navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install the frontend npm packages:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   The frontend application will start running at **`http://localhost:5173`**.

---

## Application Features

1. **Prediction Console**:
   - Enter your WBJEE rank, Category (Caste), and Quota (Home State / All India) to get an instant branch forecast.
   - Predictions are labeled with match categories (e.g. *Safe*, *Very Likely*, *Likely*, *Dream*, *Unlikely*) based on statistical analysis of historical data.
2. **WBJEE Cutoff Explorer**:
   - Scroll to the bottom panel to explore the complete WBJEE cutoff dataset.
   - Apply real-time client-side filters: **Caste/Category**, **Target Branch**, **Year**, **Round**, and **Quota**.
   - Search by branch names or categories instantly and flip through pages using pagination controls.

---

## Troubleshooting

- **History data or predictions fail to load**: Ensure the backend server is running on `http://127.0.0.1:8000`. The Vite server uses the proxy settings in `vite.config.js` to route `/predict`, `/history`, and `/raw-data` calls from port `5173` to port `8000`.
- **CORS or network errors in development**: Make sure both servers are running concurrently in separate terminals.
