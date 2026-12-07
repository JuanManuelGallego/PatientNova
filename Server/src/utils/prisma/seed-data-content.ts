import type { Language } from '../../i18n/languages.js';
import type { RecordTemplate, TemplateField } from '../../patient-types/record-template.js';
import { FAMILY_TEMPLATE_WITH_LEGACY, INDIVIDUAL_TEMPLATE_WITH_LEGACY } from '../../patient-types/migrated-templates.js';

interface Person { first: string; last: string; }

interface RecordText {
  consultationReason: string;
  earlyDevelopment: string;
  schoolAndWork: string;
  lifestyleHabits: string;
  traumaticEvents: string;
  emotionalConsiderations: string;
  physicalConsiderations: string;
  mentalHistory: string;
  objective: string;
  familyObservations: string;
  family?: {
    familyType: string;
    lifecycle: string;
    genogram: string;
    resources: string;
    difficulties: string;
    communication: string;
    rule: string;
    limits: string;
    familyContext: string;
    expectations: string;
    flexibility: string;
  };
}

/** The made-up practice `db:seed-data` writes, in the language of the screenshots it is for. */
export interface SeedContent {
  timezone: string;
  phone: (n: number) => string;
  profile: {
    displayName: string;
    jobTitle: string;
    specialty: string;
    bio: string;
    bankName: string;
  };
  types: { initial: string; followUp: string; virtual: string };
  prices: { initial: number; followUp: number; virtual: number };
  locations: { office: string; officeAddress: string; virtual: string };
  patientTypes: { individual: string; family: string };
  templates: { individual: RecordTemplate; family: RecordTemplate };
  /** In the order of the seed's patients. */
  patients: (Person & { birthPlace: string; notes: string })[];
  records: RecordText[];
  familyMembers: { name: string; relation: string }[];
  subsystemObservations: string[];
  notes: string[];
  appointmentNotes: { activities: string; breathing: string; fromRequest: string };
  /** Requests 1, 2, 3, 6, 7 and 8; 4 and 5 come from patients who booked. */
  requesters: Person[];
  blocked: { lunch: string; supervision: string };
}

const field = (key: string, label: string): TemplateField => ({ key, label, kind: 'longText', required: false, removedAt: null });

function templates(words: {
  general: string;
  reason: string;
  familyComposition: string;
  observations: string;
  history: string;
  historyFields: [ string, string, string, string, string, string, string, string ];
  familyAspects: string;
  familyFields: [ string, string, string, string, string, string, string, string, string, string, string ];
}): SeedContent[ 'templates' ] {
  const general = { title: words.general, fields: [ field('consultationReason', words.reason) ] };
  const historyKeys = [ 'earlyDevelopment', 'schoolAndWork', 'lifestyleHabits', 'traumaticEvents', 'emotionalConsiderations', 'physicalConsiderations', 'mentalHistory', 'objective' ];
  const familyKeys = [ 'familyType', 'lifecycle', 'genogram', 'resources', 'difficulties', 'communication', 'rule', 'limits', 'familyContext', 'expectations', 'flexibility' ];
  return {
    individual: {
      sections: [
        general,
        { title: words.familyComposition, fields: [ field('familyObservations', words.observations) ] },
        { title: words.history, fields: historyKeys.map((k, i) => field(k, words.historyFields[ i ]!)) },
      ],
    },
    family: {
      sections: [
        general,
        { title: words.familyAspects, fields: familyKeys.map((k, i) => field(k, words.familyFields[ i ]!)) },
      ],
    },
  };
}

const ES: SeedContent = {
  timezone: 'America/Bogota',
  phone: (n) => `+573000000${String(n).padStart(3, '0')}`,
  profile: {
    displayName: 'Dra. Ana Restrepo',
    jobTitle: 'Psicóloga clínica',
    specialty: 'Psicología clínica y sistémica',
    bio: 'Acompañamiento psicológico para adultos, parejas y familias, con enfoque sistémico y un cuidado estricto de la confidencialidad.',
    bankName: 'Banco Demo',
  },
  types: { initial: 'Consulta inicial', followUp: 'Sesión de seguimiento', virtual: 'Sesión virtual' },
  prices: { initial: 150000, followUp: 120000, virtual: 110000 },
  locations: { office: 'Consultorio Chapinero', officeAddress: 'Calle 63 # 10-40, consultorio 302', virtual: 'Videollamada' },
  patientTypes: { individual: 'Individual', family: 'Familia' },
  // A migrated database keeps the removed fields, so the Spanish seed writes the same templates.
  templates: { individual: INDIVIDUAL_TEMPLATE_WITH_LEGACY, family: FAMILY_TEMPLATE_WITH_LEGACY },
  patients: [
    { first: 'Laura', last: 'Gómez Rojas', birthPlace: 'Medellín', notes: 'Consulta por ansiedad laboral. Prefiere citas en la mañana.' },
    { first: 'Mateo', last: 'Herrera Pardo', birthPlace: 'Bogotá', notes: 'Proceso de duelo por la separación reciente.' },
    { first: 'Valentina', last: 'Cruz Mejía', birthPlace: 'Cali', notes: 'Llegó desde el portal de citas.' },
    { first: 'Santiago', last: 'Rey Ocampo', birthPlace: 'Pereira', notes: 'Dificultades de comunicación con su pareja.' },
    { first: 'Daniela', last: 'Ruiz Vélez', birthPlace: 'Bucaramanga', notes: 'Consulta familiar. Participan la pareja y los dos hijos.' },
    { first: 'Felipe', last: 'Castaño Gil', birthPlace: 'Medellín', notes: 'Consulta familiar. Contacto de la madre para la agenda.' },
    { first: 'Isabel', last: 'Montoya Díaz', birthPlace: 'Bogotá', notes: '' },
    { first: 'Andrea', last: 'Salazar Peña', birthPlace: 'Manizales', notes: 'Número escrito en el formulario de reserva; sin verificar.' },
    { first: 'Julián', last: 'Ortiz Quintero', birthPlace: 'Cartagena', notes: '' },
    { first: 'Paula', last: 'Estrada Luna', birthPlace: 'Barranquilla', notes: 'Tratamiento finalizado; pendiente de reactivación.' },
    { first: 'Ricardo', last: 'Vargas Soto', birthPlace: 'Ibagué', notes: 'Registro eliminado por solicitud del paciente.' },
    { first: 'Mariana', last: 'Londoño Arias', birthPlace: 'Medellín', notes: 'Llegó desde el portal de citas.' },
  ],
  records: [
    { consultationReason: 'Ansiedad asociada a la carga laboral y dificultad para desconectarse fuera del horario de trabajo.', earlyDevelopment: 'Sin complicaciones reportadas; hitos motores y de lenguaje dentro del rango esperado.', schoolAndWork: 'Ingeniera de sistemas, con jornadas extendidas.', lifestyleHabits: 'Sueño irregular, actividad física ocasional.', traumaticEvents: 'Ninguno reportado en la historia inicial.', emotionalConsiderations: 'Preocupación anticipatoria y tensión muscular.', physicalConsiderations: 'Cefaleas tensionales ocasionales.', mentalHistory: 'Sin antecedentes psiquiátricos previos.', objective: 'Reducir síntomas de ansiedad y mejorar límites laborales.', familyObservations: 'Apoyo constante de la madre; padre fallecido hace cinco años.' },
    { consultationReason: 'Proceso de duelo tras la separación de la pareja, con aislamiento social y bajo ánimo.', earlyDevelopment: 'Desarrollo típico; infancia estable.', schoolAndWork: 'Abogado, en transición a un nuevo empleo.', lifestyleHabits: 'Consumo social de alcohol los fines de semana.', traumaticEvents: 'Separación conyugal hace cuatro meses.', emotionalConsiderations: 'Tristeza, rumiación y sentimientos de culpa.', physicalConsiderations: 'Insomnio de conciliación.', mentalHistory: 'Un episodio depresivo leve hace seis años, sin tratamiento.', objective: 'Elaborar la pérdida y recuperar la red de apoyo.', familyObservations: 'Familia de origen extensa y cercana.' },
    { consultationReason: 'Ataques de pánico recurrentes en el transporte público.', earlyDevelopment: 'Sin hallazgos relevantes.', schoolAndWork: 'Diseñadora gráfica, trabajo independiente.', lifestyleHabits: 'Actividad física tres veces por semana.', traumaticEvents: 'Asalto en transporte público hace un año.', emotionalConsiderations: 'Evitación de espacios cerrados y temor a perder el control.', physicalConsiderations: 'Palpitaciones durante los episodios.', mentalHistory: 'Sin antecedentes previos.', objective: 'Disminuir la frecuencia de los ataques y recuperar la movilidad.', familyObservations: 'Hermana mayor con apoyo activo.' },
    { consultationReason: 'Dificultades de comunicación con la pareja y conflictos recurrentes por la crianza.', earlyDevelopment: 'Desarrollo sin novedades.', schoolAndWork: 'Docente universitario.', lifestyleHabits: 'Horarios de trabajo flexibles.', traumaticEvents: 'Ninguno reportado.', emotionalConsiderations: 'Frustración y sensación de no ser escuchado.', physicalConsiderations: 'Sin hallazgos.', mentalHistory: 'Sin antecedentes.', objective: 'Mejorar la comunicación y acordar pautas de crianza.', familyObservations: 'Dos hijos pequeños; apoyo de los abuelos paternos.' },
    { consultationReason: 'Consulta familiar por conflictos frecuentes entre los adultos y los hijos adolescentes.', earlyDevelopment: 'Desarrollo típico de los hijos; sin antecedentes relevantes.', schoolAndWork: 'Contadora; los hijos asisten a colegio.', lifestyleHabits: 'Rutina familiar con poco tiempo compartido.', traumaticEvents: 'Mudanza reciente desde otra ciudad.', emotionalConsiderations: 'Tensión y cansancio en la pareja.', physicalConsiderations: 'Sin hallazgos.', mentalHistory: 'Sin antecedentes psiquiátricos.', objective: 'Acordar normas compartidas y mejorar la comunicación familiar.', familyObservations: 'Familia de origen en otra ciudad; contacto por videollamada.', family: { familyType: 'Nuclear con hijos adolescentes', lifecycle: 'Adolescencia de los hijos', genogram: 'Tres generaciones; relación cercana con la línea materna.', resources: 'Red de apoyo extensa y buena comunicación en la pareja.', difficulties: 'Conflictos por normas y horarios.', communication: 'Tono elevado en momentos de tensión.', rule: 'Normas poco consensuadas entre los adultos.', limits: 'Límites difusos entre el subsistema parental y el filial.', familyContext: 'Mudanza reciente a la ciudad.', expectations: 'Acordar normas claras y compartidas.', flexibility: 'Disposición al cambio, con resistencia puntual.' } },
    { consultationReason: 'Consulta familiar por bajo rendimiento escolar y dificultades de conducta del hijo menor.', earlyDevelopment: 'Retraso leve en el lenguaje resuelto a los cuatro años.', schoolAndWork: 'Estudiante de bachillerato; padre comerciante.', lifestyleHabits: 'Pantallas en horario nocturno.', traumaticEvents: 'Ninguno reportado.', emotionalConsiderations: 'Irritabilidad y baja tolerancia a la frustración.', physicalConsiderations: 'Sin hallazgos.', mentalHistory: 'Sin antecedentes.', objective: 'Establecer rutinas y mejorar la relación padres-hijo.', familyObservations: 'Madre a cargo del día a día; padre con horarios extensos.', family: { familyType: 'Nuclear monoparental extendida', lifecycle: 'Edad escolar del hijo', genogram: 'Familia materna con abuela presente.', resources: 'Abuela materna que colabora con el cuidado.', difficulties: 'Desacuerdos sobre disciplina entre los padres.', communication: 'Mensajes indirectos y críticas.', rule: 'Reglas cambiantes según el humor de los adultos.', limits: 'Jerarquía poco clara en las decisiones.', familyContext: 'Separación de los padres hace tres años.', expectations: 'Coherencia en las normas y rutinas.', flexibility: 'Alta en la madre; baja en el padre.' } },
  ],
  familyMembers: [
    { name: 'Esteban Ruiz', relation: 'Pareja de la consultante' },
    { name: 'Sara Ruiz', relation: 'Hija adolescente' },
    { name: 'Tomás Ruiz', relation: 'Hijo menor' },
    { name: 'Gloria Gil', relation: 'Madre del consultante' },
    { name: 'Julián Castaño', relation: 'Padre del consultante' },
  ],
  subsystemObservations: [
    'Buena complicidad; conflictos puntuales por la crianza.',
    'Los adultos ceden con frecuencia ante los hijos.',
    'Mensajes indirectos entre la hija y la madre.',
    'La abuela toma decisiones que corresponden a los padres.',
    'Hermanos sin conflictos relevantes.',
  ],
  notes: [
    'Sesión centrada en la ansiedad anticipatoria. Se practicó respiración diafragmática y se revisó el registro de situaciones de la semana.',
    'Se abordaron conflictos de pareja a partir de un episodio reciente. Se acordó un ejercicio de escucha activa para la próxima sesión.',
    'La consultante reporta mejor descanso y menos cefaleas. Se trabajó la planeación de límites en el trabajo.',
    'Revisión de avances del proceso. Se identificaron patrones de evitación y se propusieron exposiciones graduales.',
  ],
  appointmentNotes: {
    activities: 'Traer el registro de actividades de la semana.',
    breathing: 'Revisar avances del ejercicio de respiración.',
    fromRequest: 'Creada desde una solicitud aprobada.',
  },
  requesters: [
    { first: 'Sofía', last: 'Torres Medina' },
    { first: 'Andrés', last: 'Villa Osorio' },
    { first: 'Camila', last: 'Ospina Restrepo' },
    { first: 'Jorge', last: 'Parra Ardila' },
    { first: 'Lucía', last: 'Pérez Gaitán' },
    { first: 'Tomás', last: 'Rincón Lara' },
  ],
  blocked: { lunch: 'Almuerzo', supervision: 'Supervisión clínica' },
};

const EN: SeedContent = {
  timezone: 'America/New_York',
  phone: (n) => `+12025550${String(100 + (n % 100)).padStart(3, '0')}`,
  profile: {
    displayName: 'Dr. Anna Reed',
    jobTitle: 'Clinical psychologist',
    specialty: 'Clinical and systemic psychology',
    bio: 'Psychological care for adults, couples and families, with a systemic approach and strict confidentiality.',
    bankName: 'Demo Bank',
  },
  types: { initial: 'Initial consultation', followUp: 'Follow-up session', virtual: 'Virtual session' },
  prices: { initial: 150, followUp: 120, virtual: 110 },
  locations: { office: 'Back Bay office', officeAddress: '120 Harbor Street, Suite 302', virtual: 'Video call' },
  patientTypes: { individual: 'Individual', family: 'Family' },
  templates: templates({
    general: 'General information',
    reason: 'Reason for consultation',
    familyComposition: 'Family composition',
    observations: 'Observations',
    history: 'History',
    historyFields: [ 'Early development', 'School and work', 'Habits and lifestyle', 'Prior traumatic events or stressors', 'Emotional considerations', 'Physical, etiological and health considerations', 'Mental health history', 'Goal' ],
    familyAspects: 'Family-specific aspects',
    familyFields: [ 'Family type', 'Life cycle', 'Genogram', 'Resources', 'Difficulties', 'Communication', 'Rules', 'Boundaries', 'Family context', 'Expectations', 'Flexibility to change' ],
  }),
  patients: [
    { first: 'Emily', last: 'Carter', birthPlace: 'Boston', notes: 'Work-related anxiety. Prefers morning appointments.' },
    { first: 'Michael', last: 'Brooks', birthPlace: 'Chicago', notes: 'Grieving a recent separation.' },
    { first: 'Olivia', last: 'Bennett', birthPlace: 'Austin', notes: 'Came through the booking page.' },
    { first: 'James', last: 'Sullivan', birthPlace: 'Denver', notes: 'Communication problems with his partner.' },
    { first: 'Rachel', last: 'Foster', birthPlace: 'Seattle', notes: 'Family sessions with her partner and their two children.' },
    { first: 'Ethan', last: 'Walsh', birthPlace: 'Portland', notes: 'Family sessions. His mother handles scheduling.' },
    { first: 'Grace', last: 'Mitchell', birthPlace: 'Philadelphia', notes: '' },
    { first: 'Hannah', last: 'Price', birthPlace: 'Atlanta', notes: 'Number typed in the booking form; not verified.' },
    { first: 'Daniel', last: 'Reyes', birthPlace: 'San Diego', notes: '' },
    { first: 'Megan', last: 'Clarke', birthPlace: 'Baltimore', notes: 'Treatment completed; may come back.' },
    { first: 'Robert', last: 'Hayes', birthPlace: 'Columbus', notes: 'Record deleted at the patient’s request.' },
    { first: 'Chloe', last: 'Turner', birthPlace: 'Boston', notes: 'Came through the booking page.' },
  ],
  records: [
    { consultationReason: 'Anxiety tied to workload and trouble switching off after work hours.', earlyDevelopment: 'No complications reported; motor and language milestones within the expected range.', schoolAndWork: 'Software engineer with long working days.', lifestyleHabits: 'Irregular sleep, occasional exercise.', traumaticEvents: 'None reported at intake.', emotionalConsiderations: 'Anticipatory worry and muscle tension.', physicalConsiderations: 'Occasional tension headaches.', mentalHistory: 'No prior psychiatric history.', objective: 'Reduce anxiety symptoms and set healthier boundaries at work.', familyObservations: 'Steady support from her mother; her father passed away five years ago.' },
    { consultationReason: 'Grieving the end of a relationship, with social withdrawal and low mood.', earlyDevelopment: 'Typical development; stable childhood.', schoolAndWork: 'Lawyer, moving to a new job.', lifestyleHabits: 'Social drinking on weekends.', traumaticEvents: 'Separation four months ago.', emotionalConsiderations: 'Sadness, rumination and guilt.', physicalConsiderations: 'Trouble falling asleep.', mentalHistory: 'One mild depressive episode six years ago, untreated.', objective: 'Work through the loss and rebuild his support network.', familyObservations: 'Large, close-knit family of origin.' },
    { consultationReason: 'Recurring panic attacks on public transit.', earlyDevelopment: 'Nothing of note.', schoolAndWork: 'Freelance graphic designer.', lifestyleHabits: 'Exercises three times a week.', traumaticEvents: 'Mugged on public transit a year ago.', emotionalConsiderations: 'Avoids enclosed spaces; fears losing control.', physicalConsiderations: 'Palpitations during episodes.', mentalHistory: 'No prior history.', objective: 'Fewer attacks and getting around the city again.', familyObservations: 'Older sister who is actively supportive.' },
    { consultationReason: 'Communication problems with his partner and recurring conflicts over parenting.', earlyDevelopment: 'Unremarkable development.', schoolAndWork: 'University lecturer.', lifestyleHabits: 'Flexible working hours.', traumaticEvents: 'None reported.', emotionalConsiderations: 'Frustration and a sense of not being heard.', physicalConsiderations: 'No findings.', mentalHistory: 'No history.', objective: 'Communicate better and agree on parenting guidelines.', familyObservations: 'Two young children; support from his parents.' },
    { consultationReason: 'Family sessions for frequent conflict between the parents and their teenage children.', earlyDevelopment: 'Typical development of the children; nothing relevant.', schoolAndWork: 'Accountant; the children are in school.', lifestyleHabits: 'Family routine with little time together.', traumaticEvents: 'Recent move from another city.', emotionalConsiderations: 'Tension and fatigue in the couple.', physicalConsiderations: 'No findings.', mentalHistory: 'No psychiatric history.', objective: 'Agree on shared rules and improve family communication.', familyObservations: 'Extended family in another city; they keep in touch by video call.', family: { familyType: 'Nuclear family with teenage children', lifecycle: 'Children in adolescence', genogram: 'Three generations; close ties on the mother’s side.', resources: 'Wide support network and good communication in the couple.', difficulties: 'Conflict over rules and schedules.', communication: 'Raised voices when tension builds.', rule: 'Rules the parents rarely agree on.', limits: 'Blurred boundaries between the parental and sibling subsystems.', familyContext: 'Recently moved to the city.', expectations: 'Clear rules everyone agrees on.', flexibility: 'Open to change, with some resistance.' } },
    { consultationReason: 'Family sessions for the younger son’s poor grades and behavior problems.', earlyDevelopment: 'Mild language delay, resolved by age four.', schoolAndWork: 'Middle school student; his father runs a small business.', lifestyleHabits: 'Screens late at night.', traumaticEvents: 'None reported.', emotionalConsiderations: 'Irritability and low frustration tolerance.', physicalConsiderations: 'No findings.', mentalHistory: 'No history.', objective: 'Set routines and improve the parent-child relationship.', familyObservations: 'His mother handles day-to-day life; his father works long hours.', family: { familyType: 'Single-parent household with extended family', lifecycle: 'School-age child', genogram: 'Mother’s family, with the grandmother involved.', resources: 'Maternal grandmother who helps with care.', difficulties: 'The parents disagree about discipline.', communication: 'Indirect messages and criticism.', rule: 'Rules change with the adults’ mood.', limits: 'Unclear hierarchy in decisions.', familyContext: 'The parents separated three years ago.', expectations: 'Consistent rules and routines.', flexibility: 'High in the mother; low in the father.' } },
  ],
  familyMembers: [
    { name: 'David Foster', relation: 'The patient’s partner' },
    { name: 'Sarah Foster', relation: 'Teenage daughter' },
    { name: 'Thomas Foster', relation: 'Younger son' },
    { name: 'Karen Walsh', relation: 'The patient’s mother' },
    { name: 'Brian Walsh', relation: 'The patient’s father' },
  ],
  subsystemObservations: [
    'Close bond; occasional conflict over parenting.',
    'The parents often give in to the children.',
    'Indirect messages between the daughter and her mother.',
    'The grandmother makes decisions that belong to the parents.',
    'Siblings with no notable conflict.',
  ],
  notes: [
    'Session focused on anticipatory anxiety. Practiced diaphragmatic breathing and reviewed this week’s situation log.',
    'Discussed a recent argument with her partner. Agreed on an active listening exercise for next session.',
    'Reports better sleep and fewer headaches. Worked on planning boundaries at work.',
    'Progress review. Identified avoidance patterns and proposed gradual exposure.',
  ],
  appointmentNotes: {
    activities: 'Bring this week’s activity log.',
    breathing: 'Review progress with the breathing exercise.',
    fromRequest: 'Created from an approved request.',
  },
  requesters: [
    { first: 'Sophia', last: 'Torres' },
    { first: 'Andrew', last: 'Hill' },
    { first: 'Natalie', last: 'Ward' },
    { first: 'Jordan', last: 'Parker' },
    { first: 'Lucy', last: 'Bishop' },
    { first: 'Tom', last: 'Fisher' },
  ],
  blocked: { lunch: 'Lunch', supervision: 'Clinical supervision' },
};

const FR: SeedContent = {
  timezone: 'America/Toronto',
  phone: (n) => `+15145550${String(100 + (n % 100)).padStart(3, '0')}`,
  profile: {
    displayName: 'Dre Anne Tremblay',
    jobTitle: 'Psychologue clinicienne',
    specialty: 'Psychologie clinique et systémique',
    bio: 'Accompagnement psychologique pour adultes, couples et familles, selon une approche systémique et dans le strict respect de la confidentialité.',
    bankName: 'Banque Démo',
  },
  types: { initial: 'Consultation initiale', followUp: 'Séance de suivi', virtual: 'Séance virtuelle' },
  prices: { initial: 150, followUp: 120, virtual: 110 },
  locations: { office: 'Bureau Plateau', officeAddress: '4200, rue des Érables, bureau 302', virtual: 'Vidéoconférence' },
  patientTypes: { individual: 'Individuel', family: 'Famille' },
  templates: templates({
    general: 'Renseignements généraux',
    reason: 'Motif de consultation',
    familyComposition: 'Composition familiale',
    observations: 'Observations',
    history: 'Antécédents',
    historyFields: [ 'Développement précoce', 'Scolarité et travail', 'Habitudes et mode de vie', 'Événements traumatiques ou stresseurs antérieurs', 'Considérations émotionnelles', 'Considérations physiques, étiologiques et de santé', 'Antécédents en santé mentale', 'Objectif' ],
    familyAspects: 'Aspects propres à la famille',
    familyFields: [ 'Type de famille', 'Cycle de vie', 'Génogramme', 'Ressources', 'Difficultés', 'Communication', 'Règles', 'Limites', 'Contexte familial', 'Attentes', 'Flexibilité face au changement' ],
  }),
  patients: [
    { first: 'Julie', last: 'Gagnon', birthPlace: 'Montréal', notes: 'Anxiété liée au travail. Préfère les rendez-vous le matin.' },
    { first: 'Maxime', last: 'Roy', birthPlace: 'Québec', notes: 'Deuil d’une séparation récente.' },
    { first: 'Camille', last: 'Bouchard', birthPlace: 'Laval', notes: 'Arrivée par la page de réservation.' },
    { first: 'Olivier', last: 'Côté', birthPlace: 'Sherbrooke', notes: 'Difficultés de communication avec sa conjointe.' },
    { first: 'Isabelle', last: 'Lavoie', birthPlace: 'Gatineau', notes: 'Thérapie familiale avec son conjoint et leurs deux enfants.' },
    { first: 'Félix', last: 'Gauthier', birthPlace: 'Trois-Rivières', notes: 'Thérapie familiale. La mère s’occupe des rendez-vous.' },
    { first: 'Chloé', last: 'Morin', birthPlace: 'Longueuil', notes: '' },
    { first: 'Audrey', last: 'Fortin', birthPlace: 'Saguenay', notes: 'Numéro saisi dans le formulaire de réservation; non vérifié.' },
    { first: 'Mathieu', last: 'Pelletier', birthPlace: 'Lévis', notes: '' },
    { first: 'Sophie', last: 'Bélanger', birthPlace: 'Rimouski', notes: 'Suivi terminé; pourrait revenir.' },
    { first: 'Pierre', last: 'Lévesque', birthPlace: 'Drummondville', notes: 'Dossier supprimé à la demande du patient.' },
    { first: 'Léa', last: 'Girard', birthPlace: 'Montréal', notes: 'Arrivée par la page de réservation.' },
  ],
  records: [
    { consultationReason: 'Anxiété liée à la charge de travail et difficulté à décrocher en dehors des heures de bureau.', earlyDevelopment: 'Aucune complication signalée; étapes motrices et langagières dans la norme.', schoolAndWork: 'Ingénieure en informatique, longues journées de travail.', lifestyleHabits: 'Sommeil irrégulier, activité physique occasionnelle.', traumaticEvents: 'Aucun signalé à l’évaluation initiale.', emotionalConsiderations: 'Inquiétude anticipatoire et tension musculaire.', physicalConsiderations: 'Céphalées de tension occasionnelles.', mentalHistory: 'Aucun antécédent psychiatrique.', objective: 'Réduire les symptômes anxieux et mieux poser ses limites au travail.', familyObservations: 'Soutien constant de sa mère; père décédé il y a cinq ans.' },
    { consultationReason: 'Deuil à la suite d’une rupture, avec isolement social et humeur basse.', earlyDevelopment: 'Développement typique; enfance stable.', schoolAndWork: 'Avocat, en transition vers un nouvel emploi.', lifestyleHabits: 'Consommation sociale d’alcool la fin de semaine.', traumaticEvents: 'Séparation il y a quatre mois.', emotionalConsiderations: 'Tristesse, ruminations et culpabilité.', physicalConsiderations: 'Insomnie d’endormissement.', mentalHistory: 'Un épisode dépressif léger il y a six ans, non traité.', objective: 'Traverser le deuil et rebâtir son réseau de soutien.', familyObservations: 'Famille d’origine nombreuse et proche.' },
    { consultationReason: 'Attaques de panique récurrentes dans les transports en commun.', earlyDevelopment: 'Rien de particulier.', schoolAndWork: 'Graphiste à son compte.', lifestyleHabits: 'Activité physique trois fois par semaine.', traumaticEvents: 'Agression dans le métro il y a un an.', emotionalConsiderations: 'Évitement des espaces clos et peur de perdre le contrôle.', physicalConsiderations: 'Palpitations pendant les épisodes.', mentalHistory: 'Aucun antécédent.', objective: 'Réduire la fréquence des attaques et reprendre ses déplacements.', familyObservations: 'Sœur aînée très présente.' },
    { consultationReason: 'Difficultés de communication avec sa conjointe et conflits récurrents sur l’éducation des enfants.', earlyDevelopment: 'Développement sans particularité.', schoolAndWork: 'Chargé de cours à l’université.', lifestyleHabits: 'Horaire de travail flexible.', traumaticEvents: 'Aucun signalé.', emotionalConsiderations: 'Frustration et impression de ne pas être écouté.', physicalConsiderations: 'Aucune observation.', mentalHistory: 'Aucun antécédent.', objective: 'Mieux communiquer et s’entendre sur l’éducation des enfants.', familyObservations: 'Deux jeunes enfants; soutien des grands-parents paternels.' },
    { consultationReason: 'Thérapie familiale pour des conflits fréquents entre les parents et leurs adolescents.', earlyDevelopment: 'Développement typique des enfants; rien de pertinent.', schoolAndWork: 'Comptable; les enfants vont à l’école.', lifestyleHabits: 'Routine familiale avec peu de temps passé ensemble.', traumaticEvents: 'Déménagement récent d’une autre ville.', emotionalConsiderations: 'Tension et fatigue dans le couple.', physicalConsiderations: 'Aucune observation.', mentalHistory: 'Aucun antécédent psychiatrique.', objective: 'S’entendre sur des règles communes et améliorer la communication familiale.', familyObservations: 'Famille élargie dans une autre ville; contacts par vidéoconférence.', family: { familyType: 'Famille nucléaire avec adolescents', lifecycle: 'Adolescence des enfants', genogram: 'Trois générations; liens étroits du côté maternel.', resources: 'Large réseau de soutien et bonne communication dans le couple.', difficulties: 'Conflits sur les règles et les horaires.', communication: 'Le ton monte dans les moments de tension.', rule: 'Règles peu concertées entre les parents.', limits: 'Frontières floues entre les sous-systèmes parental et fraternel.', familyContext: 'Arrivée récente dans la ville.', expectations: 'Des règles claires et partagées.', flexibility: 'Ouverture au changement, avec quelques résistances.' } },
    { consultationReason: 'Thérapie familiale pour les difficultés scolaires et de comportement du fils cadet.', earlyDevelopment: 'Léger retard de langage, résorbé à quatre ans.', schoolAndWork: 'Élève du secondaire; père commerçant.', lifestyleHabits: 'Écrans tard le soir.', traumaticEvents: 'Aucun signalé.', emotionalConsiderations: 'Irritabilité et faible tolérance à la frustration.', physicalConsiderations: 'Aucune observation.', mentalHistory: 'Aucun antécédent.', objective: 'Instaurer des routines et améliorer la relation parent-enfant.', familyObservations: 'La mère gère le quotidien; le père travaille de longues heures.', family: { familyType: 'Famille monoparentale élargie', lifecycle: 'Enfant d’âge scolaire', genogram: 'Famille maternelle, avec la grand-mère présente.', resources: 'Grand-mère maternelle qui aide aux soins.', difficulties: 'Désaccords entre les parents sur la discipline.', communication: 'Messages indirects et critiques.', rule: 'Règles qui changent selon l’humeur des adultes.', limits: 'Hiérarchie floue dans les décisions.', familyContext: 'Séparation des parents il y a trois ans.', expectations: 'Des règles et des routines cohérentes.', flexibility: 'Élevée chez la mère; faible chez le père.' } },
  ],
  familyMembers: [
    { name: 'Marc Lavoie', relation: 'Conjoint de la patiente' },
    { name: 'Emma Lavoie', relation: 'Fille adolescente' },
    { name: 'Samuel Lavoie', relation: 'Fils cadet' },
    { name: 'Nathalie Gauthier', relation: 'Mère du patient' },
    { name: 'Éric Gauthier', relation: 'Père du patient' },
  ],
  subsystemObservations: [
    'Belle complicité; conflits ponctuels sur l’éducation des enfants.',
    'Les parents cèdent souvent devant les enfants.',
    'Messages indirects entre la fille et la mère.',
    'La grand-mère prend des décisions qui reviennent aux parents.',
    'Pas de conflit notable entre les enfants.',
  ],
  notes: [
    'Séance centrée sur l’anxiété anticipatoire. Pratique de la respiration diaphragmatique et revue du journal de la semaine.',
    'Retour sur une dispute récente avec son conjoint. Exercice d’écoute active convenu pour la prochaine séance.',
    'Rapporte un meilleur sommeil et moins de céphalées. Travail sur la planification de ses limites au travail.',
    'Bilan des progrès. Repérage des comportements d’évitement et proposition d’expositions graduelles.',
  ],
  appointmentNotes: {
    activities: 'Apporter le journal d’activités de la semaine.',
    breathing: 'Revoir les progrès de l’exercice de respiration.',
    fromRequest: 'Créé à partir d’une demande approuvée.',
  },
  requesters: [
    { first: 'Sophie', last: 'Caron' },
    { first: 'André', last: 'Dubé' },
    { first: 'Catherine', last: 'Ouellet' },
    { first: 'Jérôme', last: 'Paradis' },
    { first: 'Lucie', last: 'Poirier' },
    { first: 'Thomas', last: 'Bergeron' },
  ],
  blocked: { lunch: 'Dîner', supervision: 'Supervision clinique' },
};

export const SEED_CONTENT: Record<Language, SeedContent> = { es: ES, en: EN, fr: FR };

/** `first.last@example.com`, without accents. */
export const exampleEmail = (first: string, last: string) =>
  `${first}.${last.split(' ')[ 0 ]}@example.com`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
