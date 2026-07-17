import { relations } from "drizzle-orm";
import {
  date,
  index,
  integer,
  numeric,
  pgTable,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

// Catálogo compartilhado — o nome do exercício vive em um só lugar
export const exercisesTable = pgTable("exercises", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 255 }).notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// Uma sessão de treino, pertencente a um usuário do Clerk
export const workoutsTable = pgTable(
  "workouts",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: varchar("user_id", { length: 255 }).notNull(),
    date: date().notNull().defaultNow(),
    startedAt: timestamp("started_at"), // nullable até o treino começar
    completedAt: timestamp("completed_at"), // nullable até o treino terminar
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("workouts_user_id_idx").on(t.userId)],
);

// Join: quais exercícios estão no treino e em que ordem
export const workoutExercisesTable = pgTable(
  "workout_exercises",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    workoutId: integer("workout_id")
      .notNull()
      .references(() => workoutsTable.id, { onDelete: "cascade" }),
    exerciseId: integer("exercise_id")
      .notNull()
      .references(() => exercisesTable.id, { onDelete: "restrict" }),
    order: integer().notNull().default(0), // ordem dentro do treino ("order" é quotado pelo Drizzle)
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("workout_exercises_workout_id_idx").on(t.workoutId)],
);

// Séries de um exercício dentro de um treino
export const setsTable = pgTable(
  "sets",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    workoutExerciseId: integer("workout_exercise_id")
      .notNull()
      .references(() => workoutExercisesTable.id, { onDelete: "cascade" }),
    setNumber: integer("set_number").notNull(),
    reps: integer().notNull(),
    weight: numeric({ precision: 6, scale: 2 }), // kg/lbs; nullable p/ peso corporal
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("sets_workout_exercise_id_idx").on(t.workoutExerciseId)],
);

// --- relations (habilitam db.query.*.findMany({ with: ... })) ---
export const workoutsRelations = relations(workoutsTable, ({ many }) => ({
  workoutExercises: many(workoutExercisesTable),
}));

export const exercisesRelations = relations(exercisesTable, ({ many }) => ({
  workoutExercises: many(workoutExercisesTable),
}));

export const workoutExercisesRelations = relations(
  workoutExercisesTable,
  ({ one, many }) => ({
    workout: one(workoutsTable, {
      fields: [workoutExercisesTable.workoutId],
      references: [workoutsTable.id],
    }),
    exercise: one(exercisesTable, {
      fields: [workoutExercisesTable.exerciseId],
      references: [exercisesTable.id],
    }),
    sets: many(setsTable),
  }),
);

export const setsRelations = relations(setsTable, ({ one }) => ({
  workoutExercise: one(workoutExercisesTable, {
    fields: [setsTable.workoutExerciseId],
    references: [workoutExercisesTable.id],
  }),
}));
