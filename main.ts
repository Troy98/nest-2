import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { LanguageInterceptor } from './common/interceptors/langauage.interceptor.js';
import { TransformInterceptor } from './common/interceptors/response.interceptor.js';
import { WatchInterceptor } from './common/interceptors/watch.interceptor.js';
import express from 'express'

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use("/assets",express.static(`./assets`))

  app.useGlobalInterceptors(new WatchInterceptor , new LanguageInterceptor , new TransformInterceptor)
  const port = process.env.PORT ?? 3000
  app.enableCors()
  await app.listen(port, () => {console.log(`Server is running on port ${port} 🌸`); });
}
await bootstrap();

