# بياناتك — صورة نشر بسيطة (Node 22، بدون أي أدوات بناء)
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
# python3 + xlrd اختياريان لقراءة ملفات XLS القديمة (تُحذف السطرين لو مش مطلوبة)
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip ca-certificates \
    && pip3 install --no-cache-dir --break-system-packages xlrd==2.0.2 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN node dev/build.js
ENV PORT=8080 HOST=0.0.0.0 DATA_DIR=/data
EXPOSE 8080
# القرص /data لازم يكون volume دائم (وإلا البيانات تُفقد عند إعادة النشر)
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/src/server.js"]
