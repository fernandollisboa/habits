# Lembrete

Servidorzinho na Cloudflare que lê o que falta no dia e avisa no celular às 19h.

Publicar, dentro desta pasta:

```bash
npx wrangler deploy
npx wrangler secret put CONTA_GOOGLE < ~/conta-lembrete.json
npx wrangler secret put CHAVES_PUSH < ~/chaves-push.json
```

- `CONTA_GOOGLE`: chave JSON de uma conta de serviço só com o papel **Firebase Realtime Database Viewer**.
- `CHAVES_PUSH`: saída de `npx web-push generate-vapid-keys --json`. A `publicKey` vai também em `PUSH_PUBLICA`, no `index.html`.

Os dois arquivos são segredos: nunca entram no repositório.
