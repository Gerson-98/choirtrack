import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import { UniformsService } from './uniforms.service';

// Clave sencilla para editar el programa (no es información sensible).
// Se puede cambiar con la variable UNIFORMS_PIN en Render.
const pin = () => process.env.UNIFORMS_PIN || '123123123';

function checkPin(given?: string) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(pin());
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ForbiddenException('Clave incorrecta');
}

@Controller('uniforms')
export class UniformsController {
  constructor(private readonly uniforms: UniformsService) {}

  // Público: cualquiera del coro puede consultar el programa con solo el enlace.
  @Get()
  list(@Query('year') year?: string) {
    const y = Number(year) || new Date().getFullYear();
    return this.uniforms.list(y);
  }

  @Post('pin')
  @HttpCode(200)
  verify(@Body() body: { pin?: string }) {
    checkPin(body?.pin);
    return { ok: true };
  }

  @Post('swap')
  @HttpCode(200)
  swap(@Headers('x-uniform-pin') given: string, @Body() body: { from?: string; to?: string }) {
    checkPin(given);
    return this.uniforms.swap(String(body?.from ?? ''), String(body?.to ?? ''));
  }

  @Put(':date')
  save(
    @Headers('x-uniform-pin') given: string,
    @Param('date') date: string,
    @Body() body: { women?: string[]; men?: string[]; note?: string },
  ) {
    checkPin(given);
    return this.uniforms.save(date, body);
  }

  @Delete(':date')
  remove(@Headers('x-uniform-pin') given: string, @Param('date') date: string) {
    checkPin(given);
    return this.uniforms.remove(date);
  }
}
