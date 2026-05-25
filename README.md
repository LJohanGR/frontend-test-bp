# Proyecto Front

## Descripción
Frontend de la aplicación de la prueba técnica.

## Requisitos previos
- Node.js (v14 o superior)
- npm o yarn

## Instalación

1. Clona el repositorio o descarga el proyecto
2. Navega al directorio del proyecto:
   ```bash
   cd front
   ```
3. Instala las dependencias:
   ```bash
   npm install
   ```
   o si usas yarn:
   ```bash
   yarn install
   ```

## Ejecución en desarrollo

Para ejecutar el proyecto en modo desarrollo:
```bash
npm start
```
o
```bash
yarn start
```

La aplicación estará disponible en `http://localhost:3000`

## Build para producción

Para generar la build optimizada para producción:
```bash
npm run build
```
o
```bash
yarn build
```

## Estructura del proyecto
```
src/
  ├── components/    # Componentes reutilizables
  ├── pages/        # Páginas principales
  ├── services/     # Servicios y llamadas API
  ├── styles/       # Estilos globales
  ├── App.js        # Componente raíz
  └── index.js      # Punto de entrada
```

## Stack tecnológico utilizado

| Capa | Tecnología | Versión | Propósito |
|---|---|---|---|
| UI Framework | React | 19.x | Gestión del árbol de componentes y reactividad declarativa |
| Build Tool | Vite | 8.x | Bundling con HMR para desarrollo y optimización de assets en producción |
| Visualización cartográfica | Leaflet + React-Leaflet | 1.9 / 5.x | Renderizado de mapas interactivos con capas GeoJSON |
| Visualización de datos | Recharts | 3.x | Gráficas composables basadas en SVG (barras, líneas, pie) |
| Despliegue | GitHub Pages (`gh-pages`) | 6.x | Publicación estática del bundle de producción |
| Linting | ESLint + plugins React | 10.x | Análisis estático con reglas de hooks y fast-refresh |
| Lenguaje | JavaScript (ESM) | ES2022+ | Módulos nativos con soporte completo de top-level await |
| Análisis de datos (exploración) | Python / Pandas | — | Análisis exploratorio offline del dataset CSV |

---

## Principales decisiones de producto

El análisis del dataset se realizó de forma aislada utilizando **Pandas**, inspeccionando manualmente distribuciones, frecuencias y correlaciones para identificar campos con potencial analítico relevante. Esta aproximación permitió tomar decisiones informadas sobre:

- **Qué dimensiones exponer como filtros** (variables categóricas con cardinalidad manejable).
- **Qué métricas agregar** en las tarjetas de resumen (SummaryCards) y en los paneles de gráficas (ChartPanel).
- **Qué columnas descartar o sanear** antes de su consumo en el frontend, evitando propagar ruido estadístico a la interfaz.

La prioridad fue construir una experiencia de análisis autocontenida en el cliente, sin requerir infraestructura de backend activa para la prueba técnica, manteniendo abierta la arquitectura para una futura delegación al servidor.

---

## Enfoque de procesamiento de datos

El pipeline de procesamiento tomó como referencia los catálogos oficiales compartidos para garantizar consistencia semántica en los campos clave. Las decisiones técnicas principales fueron:

1. **Validación de integridad**: Se cuantificó la proporción de registros consistentes por columna para determinar cuáles eran estadísticamente representativas.
2. **Separación de variables categóricas vs. numéricas**: Las columnas categóricas (tipo de inmueble, uso de suelo, etc.) se aislaron como candidatas directas a controles de filtrado (`FilterPanel`), mientras que las numéricas alimentan agregaciones y visualizaciones.
3. **Normalización de catálogos**: Se resolvieron inconsistencias entre identificadores numéricos y etiquetas textuales presentes en los mismos campos, asegurando que los grupos resultantes sean unívocos y correctamente interpretables.
4. **Parseo en cliente**: La lectura y transformación del CSV se encapsuló en el hook `useCSVData`, centralizando la lógica de parseo y facilitando su sustitución futura por un endpoint REST.

---

## Uso de herramientas de IA

El desarrollo se apoyó en **GitHub Copilot** con el modelo **Claude Sonnet** (via VS Code) para:

- Generación y refactorización de componentes React de forma iterativa.
- Sugerencias de estructura de hooks personalizados (`useCSVData`, `useBackendData`, `useProfile`).
- Revisión de lógica de filtrado y agregación de datos.
- Redacción y mejora de documentación técnica.

El uso de IA se orientó como asistente de productividad, manteniendo la supervisión humana sobre las decisiones arquitectónicas y de producto.

---

## Limitaciones conocidas

1. **Dependencia de identificadores geográficos externos**: El análisis cartográfico requiere la resolución de IDs de municipios y entidades federativas a geometrías GeoJSON. Sin un catálogo georreferenciado externo, el mapa no puede correlacionar registros con polígonos territoriales de forma autónoma.

2. **Contaminación de catálogos**: Un subconjunto de campos mezcla valores numéricos categóricos con etiquetas textuales dentro de la misma columna (e.g., `"1 - Casa habitación"` junto a `"1"`), lo que dificulta la agrupación determinista y genera claves duplicadas en los filtros si no se aplica un paso explícito de canonicalización.

3. **Carga computacional en cliente**: Todo el procesamiento del dataset (parseo, filtrado, agregación) ocurre en el hilo principal del navegador. Datasets de gran volumen pueden provocar bloqueos de render y degradación de la experiencia de usuario.

4. **Sin persistencia de estado de filtros**: El estado del `FilterPanel` es volátil; al recargar la página se pierde la sesión de análisis del usuario.

---

## Qué mejoraría con más tiempo

1. **Optimización de recursos y catálogos**: La mejora más crítica es disponer de catálogos normalizados y accesibles que eliminen la ambigüedad entre identificadores y etiquetas. Esto reduciría drásticamente el preprocesamiento necesario en el cliente.

2. **Delegación de procesamiento al backend**: Cargar el dataset en una base de datos relacional (e.g., PostgreSQL) permitiría delegar las operaciones de filtrado, agregación y paginación a consultas SQL optimizadas, reduciendo el payload transferido al frontend a únicamente los datos necesarios para cada vista.

3. **Integración de modelo predictivo**: Con el backend como intermediario, sería viable incorporar un modelo de predicción de valuaciones (regresión o gradient boosting) que enriquezca el dashboard con estimaciones y detección de anomalías, sin sobrecargar el navegador del usuario.

4. **Persistencia y autenticación de sesión**: Implementar autenticación con perfiles de usuario para conservar configuraciones de filtros, vistas guardadas y exportaciones programadas.

5. **Resolución geográfica automatizada**: Integrar una capa de geocodificación inversa que mapee los IDs de municipio/entidad a geometrías reales, habilitando análisis de densidad y coropletas sin intervención manual.