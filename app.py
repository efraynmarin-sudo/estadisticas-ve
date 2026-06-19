from flask import Flask, render_template, request, jsonify
import database as db

app = Flask(__name__)

# Configuración de los datasets y sus filtros/columnas
DATASETS = {
    'censo': {
        'table': 'censo_2011',
        'filters': ['Entidad Federal', 'Municipio', 'Parroquia']
    },
    'edad': {
        'table': 'edad_simple',
        'filters': ['genero', 'edad', 'anio']
    },
    'caracas': {
        'table': 'caracas_proyeccion',
        'filters': ['genero', 'parroquia', 'anio']
    },
    'nacional': {
        'table': 'nacional_proyeccion',
        'filters': ['genero', 'estado', 'anio']
    }
}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/options/<dataset>')
def get_options(dataset):
    if dataset not in DATASETS:
        return jsonify({'error': 'Dataset not found'}), 404
        
    table = DATASETS[dataset]['table']
    options = {}
    
    current_filters = {}
    if request.args.get('Entidad Federal') and request.args.get('Entidad Federal') != 'Todos':
        current_filters['estado'] = request.args.get('Entidad Federal')
    if request.args.get('Municipio') and request.args.get('Municipio') != 'Todos':
        current_filters['municipio'] = request.args.get('Municipio')
        
    for f in DATASETS[dataset]['filters']:
        if f == 'genero':
            options[f] = ['Hombres', 'Mujeres', 'Total']
        else:
            col = f
            
            where_clauses = [f"\"{col}\" IS NOT NULL"]
            params = []
            
            if f == 'Municipio' and 'estado' in current_filters:
                where_clauses.append("\"Entidad Federal\" = ?")
                params.append(current_filters['estado'])
            elif f == 'Parroquia' and dataset == 'censo':
                if 'estado' in current_filters:
                    where_clauses.append("\"Entidad Federal\" = ?")
                    params.append(current_filters['estado'])
                if 'municipio' in current_filters:
                    where_clauses.append("\"Municipio\" = ?")
                    params.append(current_filters['municipio'])
                    
            where_stmt = " AND ".join(where_clauses)
            conn = db.get_db_connection()
            res = conn.execute(f"SELECT DISTINCT \"{col}\" FROM {table} WHERE {where_stmt} ORDER BY \"{col}\" ASC", params).fetchall()
            options[f] = [r[0] for r in res]
            conn.close()
            
    return jsonify(options)

@app.route('/api/data/<dataset>')
def get_data(dataset):
    if dataset not in DATASETS:
        return jsonify({'error': 'Dataset no encontrado'}), 404
        
    table = DATASETS[dataset]['table']
    
    # Extraer filtros de los query parameters
    filters = {}
    for f in DATASETS[dataset]['filters']:
        val = request.args.get(f)
        if val and val != 'Todos':
            filters[f] = val
            
    if dataset == 'censo':
        # Censo needs aggregation to avoid returning thousands of individual points
        # Map params to database fields
        mapped_filters = {}
        if 'Entidad Federal' in filters: mapped_filters['estado'] = filters['Entidad Federal']
        if 'Municipio' in filters: mapped_filters['municipio'] = filters['Municipio']
        if 'Parroquia' in filters: mapped_filters['parroquia'] = filters['Parroquia']
        
        data = db.get_censo_summary(mapped_filters)
    else:
        # We always want all genders so the frontend can build the Gender pie chart
        db_filters = {k: v for k, v in filters.items() if k != 'genero'}
        data = db.query_data(table, db_filters)
        
    return jsonify(data)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
