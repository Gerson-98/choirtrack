import { Injectable, OnModuleInit, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { UNIFORMS_2027 } from './uniforms.data';

export interface Uniform {
  date: string; // yyyy-mm-dd (domingo)
  women: string[];
  men: string[];
  note: string | null;
}

const clean = (list: unknown): string[] =>
  Array.isArray(list)
    ? list.map((p) => String(p).trim()).filter(Boolean).slice(0, 12).map((p) => p.slice(0, 80))
    : [];

/**
 * Programa de uniformes de los domingos. La tabla se crea sola (CREATE TABLE IF
 * NOT EXISTS) y se llena con el programa 2027 la primera vez, así no hace falta
 * correr migraciones en Render.
 */
@Injectable()
export class UniformsService implements OnModuleInit {
  private readonly log = new Logger('Uniforms');
  private ready: Promise<void> | null = null;

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    this.ensure().catch((e) => this.log.error(`No se pudo preparar la tabla: ${e}`));
  }

  private ensure() {
    if (!this.ready) {
      this.ready = (async () => {
        await this.prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "Uniform" (
            "date" DATE PRIMARY KEY,
            "women" TEXT[] NOT NULL DEFAULT '{}',
            "men" TEXT[] NOT NULL DEFAULT '{}',
            "note" TEXT,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`);
        const rows = await this.prisma.$queryRawUnsafe<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM "Uniform" WHERE "date" BETWEEN '2027-01-01' AND '2027-12-31'`,
        );
        if (rows[0]?.n === 0) {
          for (const [date, women, men] of UNIFORMS_2027) {
            await this.prisma.$executeRawUnsafe(
              `INSERT INTO "Uniform" ("date","women","men") VALUES ($1::date,$2,$3) ON CONFLICT DO NOTHING`,
              date, women, men,
            );
          }
          this.log.log(`Cargados ${UNIFORMS_2027.length} uniformes de 2027`);
        }
      })().catch((e) => {
        this.ready = null;
        throw e;
      });
    }
    return this.ready;
  }

  async list(year: number): Promise<Uniform[]> {
    await this.ensure();
    return this.prisma.$queryRawUnsafe<Uniform[]>(
      `SELECT to_char("date",'YYYY-MM-DD') AS "date","women","men","note"
         FROM "Uniform" WHERE EXTRACT(YEAR FROM "date") = $1 ORDER BY "date"`,
      year,
    );
  }

  async save(date: string, body: { women?: unknown; men?: unknown; note?: unknown }) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Fecha inválida');
    await this.ensure();
    const women = clean(body.women);
    const men = clean(body.men);
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 200) : null;
    await this.prisma.$executeRawUnsafe(
      `INSERT INTO "Uniform" ("date","women","men","note","updatedAt") VALUES ($1::date,$2,$3,$4,NOW())
       ON CONFLICT ("date") DO UPDATE SET "women"=$2,"men"=$3,"note"=$4,"updatedAt"=NOW()`,
      date, women, men, note,
    );
    return { date, women, men, note };
  }

  /** Pasa el uniforme de `from` a `to`. Si `to` ya tenía uno, se intercambian. */
  async swap(from: string, to: string) {
    const ok = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    if (!ok(from) || !ok(to) || from === to) throw new BadRequestException('Fechas inválidas');
    await this.ensure();
    const rows = await this.prisma.$queryRawUnsafe<Uniform[]>(
      `SELECT to_char("date",'YYYY-MM-DD') AS "date","women","men","note" FROM "Uniform" WHERE "date" IN ($1::date,$2::date)`,
      from, to,
    );
    const a = rows.find((r) => r.date === from);
    const b = rows.find((r) => r.date === to);
    if (!a) throw new NotFoundException('Ese domingo no tiene uniforme');
    const upsert = (date: string, u: Uniform) =>
      this.prisma.$executeRawUnsafe(
        `INSERT INTO "Uniform" ("date","women","men","note","updatedAt") VALUES ($1::date,$2,$3,$4,NOW())
         ON CONFLICT ("date") DO UPDATE SET "women"=$2,"men"=$3,"note"=$4,"updatedAt"=NOW()`,
        date, u.women, u.men, u.note,
      );
    // Al intercambiar, la ropa cambia de fecha pero cada aviso se queda en su domingo.
    // Si el destino estaba libre, se mueve todo (también el aviso).
    const toU: Uniform = { ...a, date: to, note: b ? b.note : a.note };
    const fromU: Uniform | null = b ? { ...b, date: from, note: a.note } : null;
    await this.prisma.$transaction([
      upsert(to, toU),
      fromU ? upsert(from, fromU) : this.prisma.$executeRawUnsafe(`DELETE FROM "Uniform" WHERE "date" = $1::date`, from),
    ]);
    return { from: fromU, to: toU };
  }

  async remove(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Fecha inválida');
    await this.ensure();
    const n = await this.prisma.$executeRawUnsafe(`DELETE FROM "Uniform" WHERE "date" = $1::date`, date);
    if (!n) throw new NotFoundException();
    return { ok: true };
  }
}
