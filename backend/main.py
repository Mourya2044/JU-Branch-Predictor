import pandas as pd
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List
import os
import logging

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="WBJEE Predictor API")

BRANCH_MAP = {
    'Architecture Engineering (B.Arch)': 'Architecture Engineering',
    'B.Pharm / Pharmaceutical Tech.': 'B.Pharm / Pharmaceutical Technology',
    'B.Tech Food Tech & Bio-Chem (2024 ref.)': 'Food Technology & Biochemical Engineering',
    'Food Tech & Bio-Chem Engg.': 'Food Technology & Biochemical Engineering',
    'Food Tech & Bio-Chemical Engineering': 'Food Technology & Biochemical Engineering',
    'Food Technology & Bio-Chemical Engineering': 'Food Technology & Biochemical Engineering',
    'BE Construction Engg. (2024 ref.)': 'Construction Engineering',
    'Construction Technology': 'Construction Engineering',
    'BE Metallurgical Engg. (2024 ref.)': 'Metallurgical Engineering',
    'BE Power Engg. (2024 ref.)': 'Power Engineering',
    'BE Printing Engg. (2024 ref.)': 'Printing Engineering',
    'Printing Engineering & Graphic Comm.': 'Printing Engineering',
    'BE Production Engg. (2024 ref.)': 'Production Engineering',
    'Electronics & Instrumentation Engg.': 'Electronics & Instrumentation Engineering',
    'Electronics & Tele-Comm. Engg.': 'Electronics & Telecommunication Engineering',
    'Electronics & Tele-Communication Engg.': 'Electronics & Telecommunication Engineering'
}


def normalize_category(category: str) -> str:
    return {'OBC-A': 'OBC', 'OBC-B': 'OBC'}.get(category, category)


def normalize_branch(branch: str) -> str:
    return BRANCH_MAP.get(branch, branch)

class PredictionRequest(BaseModel):
    rank: int
    category: str
    quota: str

class PredictionResult(BaseModel):
    branch: str
    round: str
    probability: float
    chance: str

WEIGHTS = {
    2022: 0.1,
    2023: 0.2,
    2024: 0.3,
    2025: 0.4
}

def load_data(filepath: str) -> pd.DataFrame:
    """Loads CSV dataset and normalizes categories and branch names."""
    if not os.path.exists(filepath):
        logger.error(f"Dataset not found at {filepath}")
        raise FileNotFoundError(f"Dataset not found at {filepath}")
    
    df = pd.read_csv(filepath)
    
    # Merge OBC sub-categories
    df['category'] = df['category'].apply(normalize_category)
    
    # Normalize Branch Names
    df['branch'] = df['branch'].apply(normalize_branch)
    
    return df

def calculate_statistics(df: pd.DataFrame) -> pd.DataFrame:
    """Calculates weighted mean and standard deviation for closing ranks per group."""
    grouped = df.groupby(['branch', 'category', 'quota', 'round'])
    stats = []
    
    for name, group in grouped:
        branch, category, quota, round_name = name
        
        weights = group['year'].map(WEIGHTS).fillna(0)
        sum_w = weights.sum()
        
        if sum_w == 0:
            continue
            
        opening_values = group['or']
        closing_values = group['cr']

        weighted_or = (opening_values * weights).sum() / sum_w
        weighted_cr = (closing_values * weights).sum() / sum_w
        weighted_variance = (weights * (closing_values - weighted_cr)**2).sum() / sum_w
        weighted_std = np.sqrt(weighted_variance)
        
        # Handle 0 std_dev (e.g., only 1 year of data available)
        if pd.isna(weighted_std) or weighted_std == 0:
            weighted_std = max(weighted_cr * 0.05, 5.0)  # Min 5% of mean or 5 ranks
            
        stats.append({
            'branch': branch,
            'category': category,
            'quota': quota,
            'round': round_name,
            'mean_or': weighted_or,
            'mean_cr': weighted_cr,
            'std_cutoff': weighted_std
        })
        
    stats_df = pd.DataFrame(stats)
    
    # Synthesize missing rounds (R1, R2) to handle dataset gaps
    synthetic_stats = []
    for (branch, category, quota), group in stats_df.groupby(['branch', 'category', 'quota']):
        existing_rounds = group['round'].tolist()
        
        # Helper to find a base round to interpolate from
        def get_base_stat(preferred_order):
            for r in preferred_order:
                matches = group[group['round'] == r]
                if not matches.empty:
                    return matches.iloc[0]
            return None
            
        if 'Round 1' not in existing_rounds:
            base = get_base_stat(['Round 2', 'Final'])
            if base is not None:
                synthetic_stats.append({
                    'branch': branch, 'category': category, 'quota': quota, 'round': 'Round 1',
                    'mean_or': base['mean_or'] * 0.85, # Make R1 15% stricter
                    'mean_cr': base['mean_cr'] * 0.85,
                    'std_cutoff': base['std_cutoff']
                })
                
        if 'Round 2' not in existing_rounds:
            base = get_base_stat(['Round 1', 'Final'])
            if base is not None:
                # If we use Final, make it 5% stricter. If we use R1, make it 10% looser.
                multiplier = 0.95 if base['round'] == 'Final' else 1.10
                synthetic_stats.append({
                    'branch': branch, 'category': category, 'quota': quota, 'round': 'Round 2',
                    'mean_or': base['mean_or'] * multiplier,
                    'mean_cr': base['mean_cr'] * multiplier,
                    'std_cutoff': base['std_cutoff']
                })
                
        if 'Final' not in existing_rounds:
            base = get_base_stat(['Round 2', 'Round 1'])
            if base is not None:
                multiplier = 1.05 if base['round'] == 'Round 2' else 1.15
                synthetic_stats.append({
                    'branch': branch, 'category': category, 'quota': quota, 'round': 'Final',
                    'mean_or': base['mean_or'] * multiplier,
                    'mean_cr': base['mean_cr'] * multiplier,
                    'std_cutoff': base['std_cutoff']
                })

    if synthetic_stats:
        stats_df = pd.concat([stats_df, pd.DataFrame(synthetic_stats)], ignore_index=True)
        
    return stats_df

def calculate_probability(rank: int, mean_cutoff: float, std_cutoff: float) -> float:
    """Calculates a smoother cutoff-based probability score."""
    gap = mean_cutoff - rank
    scale = max(std_cutoff * 0.5, 25.0)
    score = 100.0 / (1.0 + np.exp(-gap / scale))
    return float(score)

def get_label(prob: float) -> str:
    """Assigns discrete chance labels based on calculated probability."""
    if prob >= 90: return "Safe"
    if prob >= 70: return "Very Likely"
    if prob >= 50: return "Likely"
    if prob >= 30: return "Dream"
    return "Unlikely"

def predict_branches(rank: int, category: str, quota: str) -> List[dict]:
    """Generates predictions for a given student profile."""
    filtered = STATS_DF[
        (STATS_DF['category'] == category) & 
        (STATS_DF['quota'] == quota)
    ]
    
    predictions = []
    for _, row in filtered.iterrows():
        prob = calculate_probability(rank, row['mean_cr'], row['std_cutoff'])
        predictions.append({
            "branch": row['branch'],
            "round": row['round'],
            "probability": round(prob, 1),
            "percentage": round(prob, 1),
            "chance": get_label(prob),
            "predicted_or": int(round(row['mean_or'])),
            "predicted_cr": int(round(row['mean_cr']))
        })
        
    predictions.sort(key=lambda x: x['probability'], reverse=True)
    return predictions


# ---- Initialization Pipeline ----
try:
    CSV_PATH = 'data_wbjee.csv'
    logger.info("Loading dataset...")
    raw_df = load_data(CSV_PATH)
    logger.info("Computing statistics...")
    STATS_DF = calculate_statistics(raw_df)
    logger.info("Backend initialized successfully.")
except Exception as e:
    logger.error(f"Failed to initialize backend: {e}")
    STATS_DF = pd.DataFrame()


# ---- API Endpoints ----
@app.post("/predict")
def predict_endpoint(req: PredictionRequest):
    if STATS_DF.empty:
        raise HTTPException(status_code=500, detail="Backend data failed to load")
    
    if req.rank <= 0:
        raise HTTPException(status_code=400, detail="Rank must be positive")
    
    logger.info(f"Predicting for rank {req.rank}, {req.category}, {req.quota}")
    results = predict_branches(req.rank, req.category, req.quota)
    return {"predictions": results}


@app.get("/history")
def history_endpoint(category: str = "General", quota: str = "HS", limit: int = 8):
    if 'raw_df' not in globals() or raw_df.empty:
        raise HTTPException(status_code=500, detail="History data failed to load")

    filtered = raw_df[
        (raw_df['category'] == normalize_category(category)) &
        (raw_df['quota'] == quota)
    ].copy()

    if filtered.empty:
        return {"history": []}

    history = []
    for _, row in filtered.iterrows():
        history.append({
            "year": int(row['year']),
            "branch": row['branch'],
            "round": row['round'],
            "opening_rank": int(row['or']),
            "closing_rank": int(row['cr'])
        })

    history.sort(key=lambda item: (-item['year'], item['branch']))
    history = history[:max(1, min(limit, 20))]

    return {"history": history}

@app.get("/raw-data")
def raw_data_endpoint():
    try:
        csv_path = 'data_wbjee.csv' if os.path.exists('data_wbjee.csv') else 'backend/data_wbjee.csv'
        if not os.path.exists(csv_path):
            raise HTTPException(status_code=404, detail="WBJEE dataset not found")
        
        df = pd.read_csv(csv_path)
        # Apply branch normalization so the branches match the prediction console ones
        df['branch'] = df['branch'].apply(normalize_branch)
        df = df.fillna("")
        
        records = []
        for _, row in df.iterrows():
            records.append({
                "year": int(row['year']),
                "branch": str(row['branch']),
                "category": str(row['category']),
                "quota": str(row['quota']),
                "round": str(row['round']),
                "opening_rank": int(row['or']),
                "closing_rank": int(row['cr'])
            })
        return {"raw_data": records}
    except Exception as e:
        logger.error(f"Error loading raw WBJEE data: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
