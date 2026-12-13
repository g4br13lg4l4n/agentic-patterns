/**
 * PATRÓN: Uso de herramientas - Tool use
 * ---------------------------
 * El catálogo de cursos NO está en el entrenamiento
 * del modelo. Sin herramientas, el modelo inventa precios y cursos con
 * total confianza o en su defecto, no hace nada.
 * Con herramientas, consulta el dato real.
 */

import { generateText, tool, stepCountIs } from 'ai';
import { z } from 'zod';
import { createTracer, model } from '../../helpers/index.js';

// ---------------------------------------------------------------------------
//  LA "BASE DE DATOS" — datos que el modelo no puede conocer
// ---------------------------------------------------------------------------

type Course = {
  id: string;
  title: string;
  hours: number;
  priceUSD: number;
  level: 'basic' | 'intermediate' | 'advanced';
  students: number;
};

const COURSE_CATALOG: Course[] = [
  {
    id: 'ts-01',
    title: 'TypeScript desde cero',
    hours: 22,
    priceUSD: 19.99,
    level: 'basic',
    students: 48_120,
  },
  {
    id: 'nest-02',
    title: 'NestJS: API REST modular',
    hours: 31,
    priceUSD: 24.99,
    level: 'intermediate',
    students: 22_450,
  },
  {
    id: 'flu-03',
    title: 'Flutter: apps multiplataforma',
    hours: 46,
    priceUSD: 29.99,
    level: 'intermediate',
    students: 61_300,
  },
  {
    id: 'agt-04',
    title: 'Agentes de IA con TypeScript',
    hours: 18,
    priceUSD: 34.99,
    level: 'advanced',
    students: 1_890,
  },
  {
    id: 'dkr-05',
    title: 'Docker para desarrolladores',
    hours: 14,
    priceUSD: 17.99,
    level: 'basic',
    students: 35_770,
  },
];



const QUESTION = "Cuanto costaria junstos el cursos de Typescript y el de Docker?"
                  + "con un 20% de descuento? Dame las horas totales de los  cursos";


                  
async function withoutTools() {

    const tracer = createTracer("sin-herramientas");

    const { text, usage } = await generateText({
        model: model,
        prompt: QUESTION,
        onStepEnd: tracer.onStepFinish
    });

    console.log(`Respuesta del modelo:`, text.green);

    return tracer.summary();
}


// ! TODO: PATRON TOOL USE

// Tool #1 find courses

const findCourses = tool({
    description: "Usar el catálogo de cursos como fuente de verdad para preguntas referentas a información de cursos",
    inputSchema: z.object({
        text: z
        .string()
        .optional()
        .describe('Curso a buscar con el título.'),
        level: z.enum(['basic', 'intermediate', 'advanced']).optional()
    }),
    execute: async({ text, level }) => {
        const filteredCourses = COURSE_CATALOG.filter((course) => {
            const matchesText = !text || course.title.toLocaleLowerCase().includes(text.toLocaleLowerCase());
            const matchesLavel = !level || course.level == level;

            return matchesLavel && matchesText;
        });

        return {
            found: filteredCourses.length,
            course: filteredCourses
        }
    }
});

const calculateTotal = tool({
    description: 'Calcula el precio total de una lista de cursos aplicando un descuento porcental ' +
    'Utilizada siempre para cualquier operación aritmetica: no calcules mentalmente. ',
    inputSchema: z.object({
        ids: z.array(z.string()).describe('IDs de los cursos. Ej: ["dkr-05"]'),
        discountPorcent: z.number().min(0).max(100).default(0)
    }),
    execute: async({ ids, discountPorcent }) => {
        const foundCourses = COURSE_CATALOG.filter((course) => {
            ids.includes(course.id)
        });

        const notFound = ids.filter(
            (id) => !COURSE_CATALOG.some(course => course.id === id)
        )

        const subtotal = foundCourses.reduce(
            (acc, course) => acc + course.priceUSD, 0
        )

        const discount = subtotal * (discountPorcent / 100);

        return {
            subtotal: Number(subtotal.toFixed(2)),
            discount: Number(discount.toFixed(2)),
            total: Number((subtotal - discount).toFixed(2)),
            notFound
        }
    }
});


async function withTools() {
    const tracer = createTracer("Con herramientas");
    const { text } = await generateText({
        model: model,
        prompt: QUESTION,
        tools: {
            findCourses,
            calculateTotal
        },
        instructions: 'Eres un asistente de catálogos de detalles de catálogos, no inventes información que no existe',
        // Por defecto generateText se detiene tras 1 paso (isStepCount(1)): el modelo pide
        // las herramientas, se ejecutan, pero nadie le devuelve los resultados.
        // Con más pasos permitidos: paso 1 = tool calls, paso 2 = respuesta final con los datos.
        stopWhen: stepCountIs(5),
        onStepEnd: tracer.onStepFinish
    });

    console.log(`Respuesta del modelo:`, text.green);
    return tracer.summary();
}



export async function toolUseMain() {
    const resultA = await withoutTools();
    const resultB = await withTools();
    console.log(`\n\n ======== Comparativa`);
    console.table({
    //    "Sin herramientas": resultA,
        "Con herramientas": resultB
    });
}