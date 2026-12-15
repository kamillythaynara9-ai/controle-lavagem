# Aplicativo Android (.apk)

O aplicativo é uma "casca" Android (Trusted Web Activity, gerada com Bubblewrap) que abre
https://controle-lavagem.vercel.app em tela cheia, sem a barra do navegador, usando o Chrome do celular
por baixo. Por isso, **atualizar o site atualiza o app sozinho**: só é preciso gerar um .apk novo
se mudar nome, ícone, cor ou o endereço.

- Pacote: `br.com.ders.lavagem` · projeto em `android/`.
- Sem barra do navegador: o site publica `app/.well-known/assetlinks.json` com a impressão digital
  (SHA-256) da chave de assinatura. Se a chave mudar, esse arquivo tem que mudar junto.
- Chave de assinatura: fora do repositório (pasta NAO-COMPARTILHAR dos arquivos do projeto). **Sem ela não dá
  para atualizar o app já instalado.** Nunca colocar a chave nem a senha no GitHub.

## Gerar de novo
1. Android SDK (build-tools 35, platform 35/36) e Java 17+.
2. `cd android && echo "sdk.dir=CAMINHO_DO_SDK" > local.properties && ./gradlew assembleRelease`
3. Subir `appVersionCode` em `android/app/build.gradle` a cada versão nova.
4. `zipalign -p 4` e `apksigner sign --ks <chave> --ks-key-alias lavagem` no `app-release-unsigned.apk`.

## Instalar no celular
Mandar o .apk (WhatsApp/Drive), tocar nele e permitir "instalar apps desta fonte". Play Store é opcional (taxa única de US$ 25).
