import { Controller, Get, Req, Res } from '@nestjs/common';
import { AppService } from './app.service.js';
import type { Request, Response } from "express";
import { pipeline } from "node:stream/promises";
import { CloudService } from './common/service/cloud.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService,private readonly cloudService: CloudService,) {}
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }


  @Get("uploads/pre-signed/*path")
  async getPresignedAsset(@Req() req: Request,) {
      const path = req.params.path as unknown as string[];
      const Key = path.join("/");
      const download = req.query.download === "true" ? "true" : "false";
      const filename =typeof req.query.filename === "string" ? req.query.filename : path[path.length - 1];
      const url = await this.cloudService.createPreSignedFetchAssetLink({ Key, download,filename,});
      return {message: "Done",url,};
  }


  @Get("uploads/*path")
  async getAsset(
      @Req() req: Request,
      @Res() res: Response,
  ) {
      const path = req.params.path as unknown as string[];
      const Key = path.join("/");
      const download = req.query.download === "true" ? "true" : "false";
      const filename = typeof req.query.filename === "string" ? req.query.filename : path[path.length - 1];
      const { Body } = await this.cloudService.getAsset({ Key });
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      if (download === "true") {
          res.setHeader("Content-Disposition", `attachment; filename="${filename.replace(/["\r\n]/g, "_")}"`,);
      }
      await pipeline(Body as NodeJS.ReadableStream, res);
  }

}
