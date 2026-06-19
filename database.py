import sqlite3

DB_NAME = 'database.db'

def get_db_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return conn

def get_filter_options(table_name, column_name):
    conn = get_db_connection()
    try:
        # Prevent SQL injection by checking table/column names if needed
        # In this context, we'll assume safe internal usage or add basic validation
        query = f"SELECT DISTINCT `{column_name}` FROM `{table_name}` WHERE `{column_name}` IS NOT NULL AND `{column_name}` != '' ORDER BY `{column_name}` ASC"
        rows = conn.execute(query).fetchall()
        return [row[column_name] for row in rows]
    except sqlite3.OperationalError:
        return []
    finally:
        conn.close()

def query_data(table_name, filters=None):
    conn = get_db_connection()
    try:
        query = f"SELECT * FROM `{table_name}`"
        params = []
        
        if filters:
            conditions = []
            for key, value in filters.items():
                if value and value != 'Todos':
                    conditions.append(f"`{key}` = ?")
                    params.append(value)
            if conditions:
                query += " WHERE " + " AND ".join(conditions)
                
        # Optional: Add grouping/aggregation depending on the request,
        # but for now we return filtered raw data or group by in python/frontend.
        # Actually, for large tables we should probably group by in SQL.
        
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]
    finally:
        conn.close()

def get_censo_summary(filters):
    # Censo has Total, Hombre, Mujer
    conn = get_db_connection()
    query = "SELECT `Entidad Federal` as estado, SUM(Total) as total, SUM(Hombre) as hombres, SUM(Mujer) as mujeres FROM censo_2011"
    
    conditions = []
    params = []
    if filters.get('estado') and filters['estado'] != 'Todos':
        conditions.append("`Entidad Federal` = ?")
        params.append(filters['estado'])
    if filters.get('municipio') and filters['municipio'] != 'Todos':
        conditions.append("`Municipio` = ?")
        params.append(filters['municipio'])
    if filters.get('parroquia') and filters['parroquia'] != 'Todos':
        conditions.append("`Parroquia` = ?")
        params.append(filters['parroquia'])
        
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
        
    query += " GROUP BY `Entidad Federal`"
    
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [dict(row) for row in rows]
