BEGIN;

CREATE TABLE IF NOT EXISTS public.tenant_assistant_prompts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    organizacion_id uuid NOT NULL REFERENCES public.organizaciones(id) ON DELETE CASCADE,
    canal text NOT NULL CHECK (canal IN ('whatsapp', 'webchat')),
    flujo text NOT NULL CHECK (flujo IN ('attention', 'prospeccion')),
    nombre text NOT NULL,
    version_activa integer NOT NULL DEFAULT 1 CHECK (version_activa > 0),
    activo boolean NOT NULL DEFAULT true,
    creado_en timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tenant_assistant_prompts_scope_unique UNIQUE (organizacion_id, canal, flujo),
    CONSTRAINT tenant_assistant_prompts_webchat_attention_only CHECK (canal <> 'webchat' OR flujo = 'attention')
);

CREATE INDEX IF NOT EXISTS tenant_assistant_prompts_organizacion_idx
    ON public.tenant_assistant_prompts (organizacion_id, canal, flujo);

CREATE TABLE IF NOT EXISTS public.tenant_assistant_prompt_versions (
    prompt_id uuid NOT NULL REFERENCES public.tenant_assistant_prompts(id) ON DELETE CASCADE,
    version integer NOT NULL CHECK (version > 0),
    instrucciones text NOT NULL,
    modelo text NOT NULL CHECK (btrim(modelo) <> ''),
    esfuerzo_razonamiento text,
    verbosidad text,
    formato_respuesta text NOT NULL DEFAULT 'text' CHECK (formato_respuesta IN ('text', 'json_object')),
    almacenar_respuesta boolean NOT NULL DEFAULT true,
    herramientas jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(herramientas) = 'array'),
    herramientas_habilitadas text[] NOT NULL DEFAULT '{}',
    creado_en timestamptz NOT NULL DEFAULT now(),
    creado_por uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
    PRIMARY KEY (prompt_id, version),
    CONSTRAINT tenant_assistant_prompt_versions_instructions_length CHECK (char_length(instrucciones) BETWEEN 1 AND 50000)
);

CREATE INDEX IF NOT EXISTS tenant_assistant_prompt_versions_created_idx
    ON public.tenant_assistant_prompt_versions (prompt_id, creado_en DESC);

ALTER TABLE public.tenant_assistant_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_assistant_prompt_versions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_assistant_prompts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenant_assistant_prompt_versions TO service_role;

COMMENT ON TABLE public.tenant_assistant_prompts IS
    'Identidad interna de los prompts por organización, canal y flujo; no representa recursos pmpt_ de OpenAI.';
COMMENT ON TABLE public.tenant_assistant_prompt_versions IS
    'Versiones inmutables de instrucciones y opciones de Responses API. herramientas conserva esquemas OpenAI variables.';
COMMENT ON COLUMN public.tenant_assistant_prompt_versions.herramientas IS
    'JSONB justificado: esquemas externos de herramientas OpenAI, variables por función y no consultadas como datos de negocio.';

COMMIT;
