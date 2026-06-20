import json

YEAR_WEIGHTS = {
    2022: 1,
    2023: 2,
    2024: 3,
    2025: 4
}

def load_data(file_path):
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    start_idx = content.find('{')
    end_idx = content.rfind('}') + 1
    json_str = content[start_idx:end_idx]
    
    return json.loads(json_str)

def get_prediction(records, key_name):
    sum_w = 0
    sum_w_x = 0
    sum_w_y = 0
    sum_w_x_y = 0
    sum_w_x2 = 0
    
    valid_records = 0
    
    for record in records:
        year = record['year']
        val = record[key_name]
        if val is None:
            continue
            
        w = YEAR_WEIGHTS.get(year, 1)
        
        sum_w += w
        sum_w_x += w * year
        sum_w_y += w * val
        sum_w_x_y += w * year * val
        sum_w_x2 += w * (year ** 2)
        valid_records += 1
        
    if valid_records == 0:
        return None
        
    # If we have less than 3 data points, linear regression will over-extrapolate wildly.
    # Instead, we use a simple Weighted Average for 1 or 2 data points.
    if valid_records < 3 or (sum_w * sum_w_x2 - sum_w_x**2) == 0:
        predicted = sum_w_y / sum_w
    else:
        # Weighted Linear Regression
        numerator = (sum_w_x_y * sum_w) - (sum_w_x * sum_w_y)
        denominator = (sum_w_x2 * sum_w) - (sum_w_x ** 2)
        m = numerator / denominator
        
        # Dampen the slope if it's too aggressive (to avoid crazy extrapolations 3 years out)
        # E.g., cap the slope at an absolute change of 10% of the average value per year
        avg_y = sum_w_y / sum_w
        max_slope = avg_y * 0.15
        if m > max_slope:
            m = max_slope
        elif m < -max_slope:
            m = -max_slope

        b = avg_y - m * (sum_w_x / sum_w)
        predicted = m * 2026 + b
        
    return max(1, int(round(predicted)))

def train_model(data):
    wbjee_data = data.get('wbjee', [])
    
    # Group data by (branch, category, quota, round)
    grouped = {}
    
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
    
    for entry in wbjee_data:
        branch = entry.get('branch')
        category = entry.get('category')
        quota = entry.get('quota')
        round_name = entry.get('round')
        year = entry.get('year')
        cr = entry.get('cr')
        opening_r = entry.get('or')
        
        if branch and category and quota and round_name and year and cr is not None:
            # Normalize branch
            branch = BRANCH_MAP.get(branch, branch)
            
            # Normalize category
            if category in ['OBC-A', 'OBC-B']:
                category = 'OBC'
                
            key = (branch, category, quota, round_name)
            if key not in grouped:
                grouped[key] = []
            grouped[key].append({'year': int(year), 'cr': int(cr), 'or': int(opening_r) if opening_r is not None else None})
            
    predictions = []
    
    for (branch, category, quota, round_name), records in grouped.items():
        predicted_cr = get_prediction(records, 'cr')
        predicted_or = get_prediction(records, 'or')
        
        if predicted_cr is not None:
            predictions.append({
                'branch': branch,
                'category': category,
                'quota': quota,
                'round': round_name,
                'predicted_or': predicted_or,
                'predicted_cr': predicted_cr
            })
        
    return predictions

if __name__ == "__main__":
    data_file = 'data.js'
    print(f"Loading data from {data_file}...")
    
    try:
        data = load_data(data_file)
        print("Data loaded successfully. Training model...")
        
        predictions = train_model(data)
        
        out_file = 'frontend/public/predictions.json'
        with open(out_file, 'w', encoding='utf-8') as f:
            json.dump(predictions, f, indent=2)
            
        print(f"Model trained! Generated {len(predictions)} predictions.")
        print(f"Saved predictions to {out_file}.")
        
    except Exception as e:
        print(f"Error: {e}")
