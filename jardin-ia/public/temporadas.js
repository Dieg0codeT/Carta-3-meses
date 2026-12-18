// Contenido de la pestaña "Temporada", mes por mes, para el centro de México.
// Puedes editar estos textos libremente: no usan a Claude ni a Notion.
// "destacada" es la planta del mes que sale en Inicio. Al tocar una planta (aquí o en Inicio)
// se abre su ficha del catálogo si la tienes aprobada; si no, su ficha general de sugeridas.js.
// Si agregas una planta nueva aquí, agrégale también su ficha en sugeridas.js.

export const TEMPORADAS = [
  {
    mes: "Enero",
    titulo: "Frío y heladas",
    resumen: "Las plantas descansan. Riega poco y protege del frío a las tropicales.",
    destacada: { nombre: "Pensamiento", texto: "Flores de colores que aguantan el frío." },
    plantar: [
      ["Pensamiento", "Flor de invierno; aguanta el frío a pleno sol."],
      ["Alhelí", "Flores perfumadas para macetas soleadas."],
      ["Caléndula", "Florece todo el invierno con poco riego."],
      ["Cilantro", "Crece mejor con el fresco."],
    ],
    cuidados: [
      ["gota", "Riega poco y por la mañana, para que la tierra no se quede fría y mojada de noche."],
      ["copo", "En noches de helada, cubre con tela a las plantas tropicales que estén afuera."],
      ["tijeras", "No podes todavía a las tropicales: espera a que pase el frío."],
    ],
  },
  {
    mes: "Febrero",
    titulo: "Se despide el frío",
    resumen: "Buen mes para podar rosales y preparar el jardín para la primavera.",
    destacada: { nombre: "Rosal", texto: "Es el mes para podarlo y plantarlo." },
    plantar: [
      ["Rosal", "Plántalo ahora para que florezca en primavera."],
      ["Limonero", "Plántalo antes de que empiece el calor."],
      ["Pensamiento", "Todavía florece con el fresco."],
      ["Lavanda", "Sol pleno y muy poco riego."],
    ],
    cuidados: [
      ["tijeras", "Poda los rosales: quita ramas secas, cruzadas y débiles."],
      ["abono", "Al final del mes, abona para preparar la primavera."],
      ["gota", "Aumenta un poco el riego conforme suba la temperatura."],
    ],
  },
  {
    mes: "Marzo",
    titulo: "Primavera y calor seco",
    resumen: "Todo empieza a crecer. Es el mejor mes para cambiar de maceta.",
    destacada: { nombre: "Jacaranda", texto: "La flor morada de la primavera." },
    plantar: [
      ["Albahaca", "En maceta, con sol de la mañana."],
      ["Petunia", "Flores todo el verano a pleno sol."],
      ["Jitomate", "Siembra en almácigo para trasplantar en mayo."],
      ["Echeveria", "Suculenta que crece rápido con el calor."],
    ],
    cuidados: [
      ["maceta", "Cambia de maceta a las plantas que ya se ven apretadas."],
      ["abono", "Abona cada 15 días: es cuando más crecen."],
      ["gota", "Riega más seguido; la tierra se seca rápido."],
    ],
  },
  {
    mes: "Abril",
    titulo: "El mes más caluroso",
    resumen: "Sol fuerte y aire seco. Cuida el riego y protege del sol de mediodía.",
    destacada: { nombre: "Bugambilia", texto: "Ama el calor y florece sin parar." },
    plantar: [
      ["Bugambilia", "Pleno sol y poco riego."],
      ["Nopal", "Resiste el calor y la sequía, y además se come."],
      ["Lavanda", "Sol pleno, tierra que drene bien."],
      ["Vinca", "Flor resistente al calor."],
    ],
    cuidados: [
      ["gota", "Riega temprano o al atardecer, nunca al mediodía."],
      ["sol", "Protege a las de sombra del sol directo de la tarde."],
      ["hoja", "Pon hojas secas o corteza sobre la tierra para que no pierda humedad."],
    ],
  },
  {
    mes: "Mayo",
    titulo: "Calor; se acercan las lluvias",
    resumen: "Prepara macetas y jardín para la temporada de lluvias.",
    destacada: { nombre: "Dalia", texto: "La flor nacional de México." },
    plantar: [
      ["Dalia", "Planta el tubérculo ahora para flores en verano."],
      ["Girasol", "Siembra directo a pleno sol."],
      ["Jitomate", "Trasplanta el almácigo de marzo."],
      ["Calabaza", "Siembra para aprovechar las lluvias."],
    ],
    cuidados: [
      ["maceta", "Revisa que tus macetas tengan buen drenaje antes de las lluvias."],
      ["bicho", "Con el calor seco aparece la araña roja: revisa el reverso de las hojas."],
      ["gota", "Sigue regando seguido hasta que empiece a llover."],
    ],
  },
  {
    mes: "Junio",
    titulo: "Empiezan las lluvias",
    resumen: "El mejor momento para plantar árboles y arbustos: la lluvia los ayuda a arraigar.",
    destacada: { nombre: "Helecho", texto: "Feliz con la humedad de las lluvias." },
    plantar: [
      ["Jacaranda", "La lluvia la ayuda a arraigar."],
      ["Pasto San Agustín", "Coloca el tapete ahora, con las lluvias."],
      ["Frijol", "La siembra de temporal, junto al maíz."],
      ["Helecho", "Agradece la humedad."],
    ],
    cuidados: [
      ["gota", "Los días que llueve, no riegues."],
      ["maceta", "Que el agua no se quede en los platos de las macetas."],
      ["abono", "Abona: con las lluvias crecen rapidísimo."],
    ],
  },
  {
    mes: "Julio",
    titulo: "Lluvias",
    resumen: "Mucho crecimiento y mucha humedad. Ojo con hongos, caracoles y babosas.",
    destacada: { nombre: "Cempasúchil", texto: "Siémbralo ahora para tenerlo en Día de Muertos." },
    plantar: [
      ["Cempasúchil", "Siembra ahora para que florezca en noviembre."],
      ["Geranio", "Sus esquejes enraízan fácil con la humedad."],
      ["Hortensia", "Sombra y tierra húmeda."],
      ["Begonia", "Para lugares con sombra."],
    ],
    cuidados: [
      ["bicho", "Revisa en la noche: caracoles y babosas salen con la humedad."],
      ["hoja", "Quita hojas con manchas para que no se extiendan los hongos."],
      ["gota", "Riega solo si la tierra está seca al tocarla."],
    ],
  },
  {
    mes: "Agosto",
    titulo: "Lluvias intensas",
    resumen: "El exceso de agua es el problema más común este mes.",
    destacada: { nombre: "Hortensia", texto: "En su mejor momento con las lluvias." },
    plantar: [
      ["Malamadre", "Buen mes para plantar sus hijitos."],
      ["Terciopelo", "Flor de verano muy colorida."],
      ["Hortensia", "Sombra y tierra húmeda."],
      ["Guayabo", "Todavía aprovecha las lluvias para arraigar."],
    ],
    cuidados: [
      ["gota", "Hojas amarillas suelen ser exceso de agua: deja secar la tierra."],
      ["maceta", "Mete bajo techo las suculentas y cactus en maceta."],
      ["bicho", "Sigue vigilando caracoles, babosas y hongos."],
    ],
  },
  {
    mes: "Septiembre",
    titulo: "Últimas lluvias",
    resumen: "Las lluvias bajan. Buen mes para aromáticas y para un último abono fuerte.",
    destacada: { nombre: "Romero", texto: "Aromática que aguanta todo." },
    plantar: [
      ["Romero", "Sol y poco riego."],
      ["Lavanda", "Aprovecha antes del frío."],
      ["Lechuga", "Crece bien con el fresco que viene."],
      ["Ajo", "Siembra entre septiembre y noviembre."],
    ],
    cuidados: [
      ["abono", "Último abono fuerte del año."],
      ["tijeras", "Poda ligera para dar forma antes del invierno."],
      ["gota", "Vuelve a regar conforme dejen de caer lluvias."],
    ],
  },
  {
    mes: "Octubre",
    titulo: "Fin de las lluvias",
    resumen: "Temporada de cempasúchil. Prepara el jardín para el frío.",
    destacada: { nombre: "Cempasúchil", texto: "La flor de Día de Muertos." },
    plantar: [
      ["Cempasúchil", "Para tu ofrenda y tu jardín."],
      ["Cebolla", "Siembra para cosechar en primavera."],
      ["Cilantro", "Empieza su mejor temporada."],
      ["Pensamiento", "Para tener flores todo el invierno."],
    ],
    cuidados: [
      ["gota", "Reduce el riego poco a poco."],
      ["abono", "Deja de abonar a las plantas tropicales."],
      ["maceta", "Ubica dónde meterás a las tropicales cuando llegue el frío."],
    ],
  },
  {
    mes: "Noviembre",
    titulo: "Empieza el frío",
    resumen: "Llegan las nochebuenas. Las plantas crecen más lento.",
    destacada: { nombre: "Nochebuena", texto: "Ya llegaron. Pregunta por tamaños y colores." },
    plantar: [
      ["Pensamiento", "Flor de invierno; aguanta el frío."],
      ["Caléndula", "Florece todo el invierno."],
      ["Rábano", "Listo en un mes."],
      ["Cilantro", "Crece mejor con el fresco."],
    ],
    cuidados: [
      ["copo", "Mete bajo techo a las tropicales en las noches frías."],
      ["gota", "Riega menos: la tierra tarda más en secarse."],
      ["abono", "No abones hasta la primavera."],
    ],
  },
  {
    mes: "Diciembre",
    titulo: "Secas y noches frías",
    resumen: "Las plantas crecen más lento. Buen momento para flores de invierno y para proteger a las tropicales.",
    destacada: { nombre: "Nochebuena", texto: "La planta de la temporada." },
    plantar: [
      ["Pensamiento", "Flor de invierno; aguanta el frío a pleno sol."],
      ["Caléndula", "Florece todo el invierno con poco riego."],
      ["Cilantro", "Crece mejor con el fresco; en maceta o huerto."],
      ["Nochebuena", "La planta de la temporada. Lejos de corrientes frías."],
    ],
    cuidados: [
      ["gota", "Riega menos: la tierra tarda más en secarse."],
      ["copo", "En noches de helada, cubre a las plantas tropicales que estén afuera."],
      ["viento", "Aleja las de interior de ventanas con corriente de aire frío."],
    ],
  },
];
