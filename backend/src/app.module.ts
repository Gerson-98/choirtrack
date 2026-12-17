import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { DirectorGuard } from './director.guard';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';
import { UniformsController } from './uniforms.controller';
import { UniformsService } from './uniforms.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET') || 'default-secret',
        signOptions: { expiresIn: '1d' },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AppController, UsersController, PermissionsController, UniformsController],
  providers: [AppService, PrismaService, UsersService, DirectorGuard, PermissionsService, UniformsService],
})
export class AppModule {}
