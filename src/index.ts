import { z } from 'zod';

// 1. 定义请求参数规则（完全保留你原有校验逻辑）
const GenerateImageSchema = z.object({
  prompt: z.string().min(1, '提示词不能为空').max(2048, '提示词最多2048字符'),
  steps: z.number().int().min(1).max(8).default(4).optional(), // FLUX最快4步，质量足够
});

// 2. 声明环境变量类型（保留原有类型定义，适配Cloudflare Workers）
export interface Env {
  AI: Ai; // 对应wrangler.jsonc中的"AI"绑定
}

// 3. 核心请求处理逻辑（仅在返回环节加转换，其余完全不变）
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // 只允许POST请求（保留你原有规则）
    if (request.method !== 'POST') {
      return new Response('仅支持POST请求', { status: 405 });
    }

    try {
      // 解析并校验请求参数（保留你原有Zod校验）
      const requestBody = await request.json();
      const validParams = GenerateImageSchema.parse(requestBody);

      // 调用Cloudflare Workers AI的FLUX.1-schnell模型（完全复用你原有调用逻辑）
      const aiResponse = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', validParams);

      // 关键修改：Base64转PNG（Workers TypeScript环境兼容）
      const base64 = aiResponse.image; // 你原有代码中已验证的base64字段
      const binaryString = atob(base64); // 解码base64为二进制字符串
      const uint8Array = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        uint8Array[i] = binaryString.charCodeAt(i); // 转换为Uint8Array（Workers原生支持）
      }

      // 直接返回PNG图片（替代原有返回Base64的JSON）
      return new Response(uint8Array, {
        headers: {
          'Content-Type': 'image/png', // FLUX模型默认生成PNG格式，精准匹配
          'Access-Control-Allow-Origin': '*', // 支持n8n/Postman跨域调用
          'Content-Length': uint8Array.length.toString(), // 优化传输效率
        },
      });

    } catch (error) {
      // 保留你原有错误处理逻辑（返回JSON格式错误信息，方便排查）
      return Response.json({
        success: false,
        error: (error as Error).message
      }, { status: 400 });
    }
  },
} satisfies ExportedHandler<Env>;