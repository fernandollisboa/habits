# Lembrete e porta

Servidorzinho na Cloudflare que faz duas coisas:

- **Lembrete:** às 19h, avisa no celular o que falta no dia.
- **Porta:** com uma senha, deixa um assistente ler os dados, adicionar, editar e marcar. Não apaga nada.

O passo a passo para publicar está na [issue 6](https://github.com/fernandollisboa/habits/issues/6).

Os segredos ficam só na Cloudflare, nunca no repositório: `CONTA_GOOGLE`, `CHAVES_PUSH` e `SENHA_PORTA`.

## Usar a porta

`https://habitos-api.tolisa.com.br`, sempre com `Authorization: Bearer <senha>`.

`GET` devolve os dados e o dia de hoje. `POST` grava de 1 a 50 mudanças, todas ou nenhuma:

```json
{ "mudancas": [
  { "tipo": "links", "campos": { "nome": "Exemplo", "url": "https://example.com" } },
  { "tipo": "tarefas", "dia": "2027-01-04", "campos": { "texto": "comprar pão" } },
  { "tipo": "leituras", "campos": { "mes": "2027-02", "titulo": "Livro", "autor": "", "pontos": 1 } },
  { "tipo": "habitos", "id": "ler", "campos": { "meta": 4 } },
  { "tipo": "feitos", "habito": "ler", "dia": "2027-01-04" }
] }
```

Sem `id`, cria; com `id`, edita um item que já existe.
