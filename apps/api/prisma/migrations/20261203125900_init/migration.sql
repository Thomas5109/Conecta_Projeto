-- CreateEnum
CREATE TYPE "canal_comunicacao_enum" AS ENUM ('WHATSAPP', 'SMS', 'PUSH', 'LIGACAO');

-- CreateEnum
CREATE TYPE "frequencia_dias_enum" AS ENUM ('DIARIAMENTE', 'DIAS_UTEIS', 'FINS_DE_SEMANA', 'PERSONALIZADO');

-- CreateEnum
CREATE TYPE "parentesco_enum" AS ENUM ('CONJUGE', 'FILHO_A', 'IRMAO_A', 'PAI_MAE', 'AMIGO_A', 'CUIDADOR_A', 'OUTRO');

-- CreateEnum
CREATE TYPE "sexo_enum" AS ENUM ('MASCULINO', 'FEMININO', 'OUTRO');

-- CreateEnum
CREATE TYPE "status_conta" AS ENUM ('ATIVO', 'INATIVO', 'SUSPENSO');

-- CreateEnum
CREATE TYPE "status_contato_enum" AS ENUM ('ATIVO', 'INATIVO', 'BLOQUEADO');

-- CreateEnum
CREATE TYPE "status_envio_enum" AS ENUM ('PENDENTE', 'PROCESSANDO', 'ENVIADO', 'FALHA', 'ENTREGUE');

-- CreateEnum
CREATE TYPE "tipo_de_codigo_loinc" AS ENUM ('41653-7', '85354-9');

-- CreateEnum
CREATE TYPE "tipo_de_unidade_ucum" AS ENUM ('mg/dL', 'mm[Hg]');

-- CreateEnum
CREATE TYPE "tipo_usr" AS ENUM ('CLIENTE', 'ADMIN');

-- CreateTable
CREATE TABLE "evento_medicao" (
    "id_evento_medicao" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "id_cliente" VARCHAR(255) NOT NULL,
    "id_tipo_medicao" VARCHAR(255) NOT NULL,
    "data_hora_do_evento" TIMESTAMPTZ(6) NOT NULL,
    "fhir_observation_payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "evento_medicao_pkey" PRIMARY KEY ("id_evento_medicao")
);

-- CreateTable
CREATE TABLE "alerta_medicao" (
    "id_alerta" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "id_evento_medicao" VARCHAR(255) NOT NULL,
    "texto_da_notificacao" VARCHAR(500) NOT NULL,
    "data_e_hora_geracao" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "alerta_medicao_pkey" PRIMARY KEY ("id_alerta")
);

-- CreateTable
CREATE TABLE "contato_de_emergencia" (
    "id_contato_emergencia" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "id_cliente" VARCHAR(255) NOT NULL,
    "nome" VARCHAR(255) NOT NULL,
    "telefone" VARCHAR(25) NOT NULL,
    "parentesco" "parentesco_enum" NOT NULL,
    "status" "status_contato_enum" NOT NULL DEFAULT 'ATIVO',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "contato_de_emergencia_pkey" PRIMARY KEY ("id_contato_emergencia")
);

-- CreateTable
CREATE TABLE "envio_alerta" (
    "id_envio" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "id_alerta" VARCHAR(255) NOT NULL,
    "id_contato_emergencia" VARCHAR(255) NOT NULL,
    "canal_de_comunicacao" "canal_comunicacao_enum" NOT NULL,
    "status_de_envio" "status_envio_enum" NOT NULL DEFAULT 'PENDENTE',
    "data_e_hora_do_envio" TIMESTAMPTZ(6),
    "data_e_hora_do_recebimento" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "envio_alerta_pkey" PRIMARY KEY ("id_envio")
);

-- CreateTable
CREATE TABLE "lembrete_medicao" (
    "id_lembrete" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "id_cliente" VARCHAR(255) NOT NULL,
    "id_tipo_medicao" VARCHAR(255) NOT NULL,
    "horario_programado" TIME(6) NOT NULL,
    "fuso_horario" VARCHAR(50) NOT NULL DEFAULT 'America/Campo_Grande',
    "notificacao_ativa" BOOLEAN NOT NULL DEFAULT true,
    "frequencia_dias" "frequencia_dias_enum" NOT NULL,
    "versao" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "lembrete_medicao_pkey" PRIMARY KEY ("id_lembrete")
);

-- CreateTable
CREATE TABLE "tipo_medicao" (
    "id_tipo_medicao" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "nome_medicao" VARCHAR(30) NOT NULL,
    "unidade_de_medida" "tipo_de_unidade_ucum" NOT NULL,
    "codigo_loinc" "tipo_de_codigo_loinc" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "tipo_medicao_pkey" PRIMARY KEY ("id_tipo_medicao")
);

-- CreateTable
CREATE TABLE "usuario" (
    "id_usuario" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "cpf" VARCHAR(11) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "status_da_conta" "status_conta" DEFAULT 'ATIVO',
    "tipo_usuario" "tipo_usr" DEFAULT 'CLIENTE',
    "senha" VARCHAR(255) NOT NULL,
    "data_cadastro" DATE NOT NULL DEFAULT CURRENT_DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id_usuario")
);

-- CreateTable
CREATE TABLE "usuario_cliente" (
    "id_cliente" VARCHAR(255) NOT NULL DEFAULT (gen_random_uuid())::text,
    "id_usuario" VARCHAR(255) NOT NULL,
    "nome" VARCHAR(255) NOT NULL,
    "telefone" VARCHAR(25) NOT NULL,
    "data_de_nascimento" DATE NOT NULL,
    "sexo" "sexo_enum" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "usuario_cliente_pkey" PRIMARY KEY ("id_cliente")
);

-- CreateIndex
CREATE INDEX "idx_evento_medicao_fhir" ON "evento_medicao" USING GIN ("fhir_observation_payload");

-- CreateIndex
CREATE INDEX "idx_alerta_evento" ON "alerta_medicao"("id_evento_medicao");

-- CreateIndex
CREATE INDEX "idx_contato_emergencia_cliente" ON "contato_de_emergencia"("id_cliente");

-- CreateIndex
CREATE INDEX "idx_contato_emergencia_sync" ON "contato_de_emergencia"("id_cliente", "updated_at");

-- CreateIndex
CREATE INDEX "idx_envio_alerta_pendente" ON "envio_alerta"("status_de_envio") WHERE (status_de_envio = 'PENDENTE'::status_envio_enum);

-- CreateIndex
CREATE INDEX "idx_lembrete_sincronizacao" ON "lembrete_medicao"("id_cliente", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "tipo_medicao_nome_medicao_key" ON "tipo_medicao"("nome_medicao");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_cpf_key" ON "usuario"("cpf");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_cliente_id_usuario_key" ON "usuario_cliente"("id_usuario");

-- AddForeignKey
ALTER TABLE "evento_medicao" ADD CONSTRAINT "fk_evento_cliente" FOREIGN KEY ("id_cliente") REFERENCES "usuario_cliente"("id_cliente") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "evento_medicao" ADD CONSTRAINT "fk_tipo_medicao" FOREIGN KEY ("id_tipo_medicao") REFERENCES "tipo_medicao"("id_tipo_medicao") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "alerta_medicao" ADD CONSTRAINT "alerta_medicao_id_evento_medicao_fkey" FOREIGN KEY ("id_evento_medicao") REFERENCES "evento_medicao"("id_evento_medicao") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "contato_de_emergencia" ADD CONSTRAINT "fk_contato_cliente" FOREIGN KEY ("id_cliente") REFERENCES "usuario_cliente"("id_cliente") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "envio_alerta" ADD CONSTRAINT "envio_alerta_id_alerta_fkey" FOREIGN KEY ("id_alerta") REFERENCES "alerta_medicao"("id_alerta") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "envio_alerta" ADD CONSTRAINT "envio_alerta_id_contato_emergencia_fkey" FOREIGN KEY ("id_contato_emergencia") REFERENCES "contato_de_emergencia"("id_contato_emergencia") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "lembrete_medicao" ADD CONSTRAINT "lembrete_medicao_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "usuario_cliente"("id_cliente") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "lembrete_medicao" ADD CONSTRAINT "lembrete_medicao_id_tipo_medicao_fkey" FOREIGN KEY ("id_tipo_medicao") REFERENCES "tipo_medicao"("id_tipo_medicao") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "usuario_cliente" ADD CONSTRAINT "fk_usuario" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id_usuario") ON DELETE CASCADE ON UPDATE NO ACTION;
