import { config } from "dotenv";

import {
  exercisesTable,
  setsTable,
  workoutExercisesTable,
  workoutsTable,
} from "./schema";

// Precisa rodar antes de qualquer import de ./index, que lê DATABASE_URL no
// topo do módulo. Por isso o db entra por import dinâmico dentro de main().
config({ path: ".env.local" });

const USER_A = "user_2aB3cD4eF5gH6iJ7kL8mN9oP";
const USER_B = "user_2zY9xW8vU7tS6rQ5pO4nM3lK";

type SetSeed = { reps: number; weight: string | null };
type ExerciseSeed = { name: string; sets: SetSeed[] };
type WorkoutSeed = {
  userId: string;
  date: string;
  startedAt: string | null;
  completedAt: string | null;
  exercises: ExerciseSeed[];
};

// weight é numeric -> o Drizzle 0.x usa string no TS, não number.
// weight null = peso corporal (barra fixa), diferente de 0 kg.
const s = (reps: number, weight: string | null = null): SetSeed => ({
  reps,
  weight,
});

const WORKOUTS: WorkoutSeed[] = [
  {
    userId: USER_A,
    date: "2026-07-06",
    startedAt: "18:05",
    completedAt: "19:12",
    exercises: [
      {
        name: "Supino Reto com Barra",
        sets: [s(10, "60"), s(8, "70"), s(6, "75")],
      },
      {
        name: "Supino Inclinado com Halteres",
        sets: [s(12, "22.5"), s(10, "25"), s(8, "25")],
      },
      {
        name: "Desenvolvimento Militar",
        sets: [s(10, "35"), s(8, "40"), s(6, "40")],
      },
      {
        name: "Tríceps Testa",
        sets: [s(12, "25"), s(12, "25"), s(10, "27.5")],
      },
    ],
  },
  {
    userId: USER_A,
    date: "2026-07-08",
    startedAt: "18:10",
    completedAt: "19:24",
    exercises: [
      { name: "Remada Curvada", sets: [s(10, "50"), s(8, "60"), s(8, "60")] },
      { name: "Puxada Alta", sets: [s(12, "45"), s(10, "50"), s(8, "55")] },
      // peso corporal: weight fica null
      { name: "Barra Fixa", sets: [s(8), s(6), s(5)] },
      { name: "Rosca Direta", sets: [s(12, "14"), s(10, "16"), s(10, "16")] },
    ],
  },
  {
    userId: USER_A,
    date: "2026-07-10",
    startedAt: "07:30",
    completedAt: "08:41",
    exercises: [
      {
        name: "Agachamento Livre",
        sets: [s(10, "70"), s(8, "85"), s(6, "95"), s(6, "95")],
      },
      {
        name: "Leg Press 45°",
        sets: [s(12, "140"), s(12, "160"), s(10, "180")],
      },
      {
        name: "Levantamento Terra",
        sets: [s(8, "90"), s(5, "110"), s(5, "110")],
      },
    ],
  },
  {
    // mesmo treino do dia 06, com carga maior — serve p/ testar progressão
    userId: USER_A,
    date: "2026-07-13",
    startedAt: "18:00",
    completedAt: "19:05",
    exercises: [
      {
        name: "Supino Reto com Barra",
        sets: [s(10, "65"), s(8, "75"), s(6, "80")],
      },
      {
        name: "Supino Inclinado com Halteres",
        sets: [s(12, "25"), s(10, "27.5"), s(8, "27.5")],
      },
      {
        name: "Desenvolvimento Militar",
        sets: [s(10, "37.5"), s(8, "42.5"), s(5, "42.5")],
      },
      {
        name: "Tríceps Testa",
        sets: [s(12, "27.5"), s(12, "27.5"), s(10, "30")],
      },
    ],
  },
  {
    // registro retroativo: só a data, sem cronômetro
    userId: USER_A,
    date: "2026-07-15",
    startedAt: null,
    completedAt: null,
    exercises: [
      { name: "Rosca Direta", sets: [s(12, "16"), s(12, "16"), s(10, "18")] },
    ],
  },
  {
    userId: USER_B,
    date: "2026-07-12",
    startedAt: "06:15",
    completedAt: "07:02",
    exercises: [
      {
        name: "Agachamento Livre",
        sets: [s(12, "40"), s(10, "50"), s(10, "50")],
      },
      { name: "Leg Press 45°", sets: [s(15, "100"), s(12, "120")] },
    ],
  },
  {
    // em andamento: começou e não terminou, séries incompletas
    userId: USER_A,
    date: "2026-07-17",
    startedAt: "18:03",
    completedAt: null,
    exercises: [
      { name: "Remada Curvada", sets: [s(10, "55"), s(8, "62.5")] },
      { name: "Puxada Alta", sets: [s(12, "50")] },
    ],
  },
];

// O "Z" no fim é obrigatório. Sem ele o JS lê a string como hora LOCAL, converte
// para UTC ao gravar, e o horário chega deslocado pelo fuso da máquina (-3h aqui).
// As colunas são `timestamp without time zone`: guardam relógio de parede, sem
// fuso. Fingir que já é UTC faz o horário atravessar intacto até o banco.
function at(day: string, time: string | null) {
  return time ? new Date(`${day}T${time}:00Z`) : null;
}

async function main() {
  const { db } = await import("./index");

  // Ordem inversa das FKs. As cascatas dariam conta, mas explícito é mais claro
  // — e sem isso a 2ª execução estoura no unique de exercises.name.
  console.log("limpando tabelas...");
  await db.delete(setsTable);
  await db.delete(workoutExercisesTable);
  await db.delete(workoutsTable);
  await db.delete(exercisesTable);

  // Catálogo: nomes únicos, na ordem em que aparecem nos treinos
  const exerciseNames = [
    ...new Set(WORKOUTS.flatMap((w) => w.exercises.map((e) => e.name))),
  ];
  const exercises = await db
    .insert(exercisesTable)
    .values(exerciseNames.map((name) => ({ name })))
    .returning();
  const exerciseIdByName = new Map(exercises.map((e) => [e.name, e.id]));
  console.log(`${exercises.length} exercícios`);

  // id é generatedAlwaysAsIdentity: o banco escolhe, não dá p/ mandar um valor.
  // Por isso cada nível insere, pega os ids de volta e só então monta o próximo.
  const workouts = await db
    .insert(workoutsTable)
    .values(
      WORKOUTS.map((w) => ({
        userId: w.userId,
        date: w.date,
        startedAt: at(w.date, w.startedAt),
        completedAt: at(w.date, w.completedAt),
        createdAt: at(w.date, w.startedAt) ?? at(w.date, "12:00")!,
      })),
    )
    .returning();
  console.log(`${workouts.length} treinos`);

  const workoutExercises = await db
    .insert(workoutExercisesTable)
    .values(
      WORKOUTS.flatMap((w, wi) =>
        w.exercises.map((e, order) => ({
          workoutId: workouts[wi].id,
          exerciseId: exerciseIdByName.get(e.name)!,
          order, // 0-based, acompanhando o default da coluna
        })),
      ),
    )
    .returning();
  console.log(`${workoutExercises.length} exercícios em treinos`);

  const allSets = WORKOUTS.flatMap((w) => w.exercises).flatMap((e, i) =>
    e.sets.map((set, si) => ({
      workoutExerciseId: workoutExercises[i].id,
      setNumber: si + 1, // 1-based: "série 1", "série 2"
      reps: set.reps,
      weight: set.weight,
    })),
  );
  await db.insert(setsTable).values(allSets);
  console.log(`${allSets.length} séries`);

  console.log("seed concluído");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
