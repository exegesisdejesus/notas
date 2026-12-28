// Notas de ejemplo para la primera ejecución. Sus vocabularios se cruzan a
// propósito para que el grafo TF-IDF y las comunidades Louvain se vean desde
// el primer arranque.

export const SEED_NOTES = [
  {
    title: 'Viaje a Oaxaca',
    template: 'viaje',
    tags: ['viaje', 'oaxaca'],
    body: `# Diario de viaje: Oaxaca

Última revisión antes de salir. El vuelo sale del aeropuerto Benito Juárez a las 7:40 de la mañana, así que hay que estar ahí a las 5:30.

## Itinerario
- Día 1: llegada, hotel en el centro y comida en el mercado: tlayudas, quesillo y una muestra de mole negro.
- Día 2: Monte Albán por la mañana; por la tarde, museo de las culturas.
- Día 3: Hierve el Agua y el árbol del Tule.
- Día 4: Mitla y taller de mezcal en Santiago Matatlán.

## Qué llevar en la mochila
- Protector solar y gorra
- Tenis cómodos para caminar
- Suéter para la noche
- Cámara y cargador

## Pendientes
- [ ] Confirmar la reservación del hotel
- [ ] Comprar boletos de autobús para Mitla
- [ ] Llevar la receta médica por si acaso
- [ ] Aprender a preparar el [[Receta de mole negro|mole]] antes de diciembre
- [ ] Comprar chiles y chocolate en el mercado para cocinar el mole con mamá en la cocina de la casa

## Presupuesto estimado
- Vuelo redondo: 3,800 pesos
- Hotel (4 noches): 2,400 pesos
- Comida y mercados: 1,500 pesos
- Entradas y talleres: 700 pesos`
  },
  {
    title: 'Receta de mole negro',
    template: 'receta',
    tags: ['receta', 'cocina'],
    body: `# Mole negro oaxaqueño (receta de la abuela)

La abuela preparaba este mole cada diciembre, en la cocina de la casa en Oaxaca. El secreto es tostar bien los chiles a fuego lento y no tener prisa.

## Ingredientes
- 4 chiles chilhuacle negro
- 3 chiles pasilla
- 500 gramos de jitomate
- 1 plátano macho
- 100 gramos de almendras
- 50 gramos de ajonjolí
- 1 tortilla tostada
- Media tablilla de chocolate
- Sal al gusto

## Preparación
1. Tostar los chiles, desvenar y remojar.
2. Freír el plátano, el jitomate y la tortilla.
3. Moler todo con las almendras y el ajonjolí.
4. Cocinar la salsa con el chocolate y sal, moviendo sin parar.
5. Servir con pollo y tortillas calientes.

## Notas
- La primera vez lo intenté en mi cocina y no quedó igual, pero la familia dijo que estaba sabroso.
- Para la cena de diciembre lo hacemos junto con [[Carta para mamá|la sorpresa]].
- Antes de ir a [[Viaje a Oaxaca]] quiero probar el mole del mercado y comprar chiles, chocolate y almendras para traer.`
  },
  {
    title: 'Carta para mamá',
    template: 'carta',
    tags: ['familia', 'carta'],
    body: `# Carta para mamá

Querida mamá:

Te escribo esta carta antes de dormir, como cuando era niño. Quiero que sepas que agradezco cada desayuno que preparaste y cada consejo, aunque en ese momento no lo entendiera.

Recuerdo la cocina de la abuela en Oaxaca: el olor a mole negro, las tortillas calientes y tú ayudándola a tostar los chiles. Por eso en diciembre quiero preparar juntos la cena, y que me enseñes los secretos de la [[Receta de mole negro]].

También quiero pedirte que no olvides tus pastillas. La doctora dijo que la vitamina D se toma con el desayuno, y la metformina en la mañana y en la noche. Te voy a ayudar con los recordatorios: ya revisé tus [[Pastillas y citas del doctor]].

Te quiero mucho. Nos vemos en enero para el cumpleaños de papá.

Con cariño,
Tu hijo`
  },
  {
    title: 'Pastillas y citas del doctor',
    template: 'salud',
    tags: ['salud'],
    body: `# Horario de pastillas de mamá

Recordatorio de las medicinas y citas. Revisar cada semana y avisarle por teléfono.

## Medicamentos
| Medicina | Dosis | Horario |
| --- | --- | --- |
| Metformina | 850 mg | Desayuno y cena |
| Vitamina D | 1000 UI | Con el desayuno |
| Losartán | 50 mg | Antes de dormir |

## Citas
- Doctor Ramírez (medicina interna): 15 de enero, 9:30
- Laboratorio (análisis de sangre, en ayunas): 22 de enero, 7:00
- Dentista: primera semana de febrero

## Pendientes
- [ ] Renovar la prescripción de la metformina
- [ ] Comprar vitamina D
- [ ] Llamar a la farmacia para confirmar precios
- [ ] Agregar recordatorios en el teléfono de mamá

La presión arterial se mide cada semana y se anota en la libreta de la cocina.`
  }
]
