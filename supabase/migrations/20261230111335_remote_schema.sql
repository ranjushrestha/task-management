SET local check_function_bodies = off;

CREATE TABLE "public"."subtasks" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "task_id"      uuid                     NOT NULL,
  "title"        text                     NOT NULL,
  "is_completed" boolean                  NOT NULL DEFAULT false,
  "updated_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "version"      integer                  NOT NULL DEFAULT 1,
  CONSTRAINT "subtasks_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."subtasks"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."task_activity" (
  "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "task_id"     uuid                     NOT NULL,
  "user_id"     uuid                     NOT NULL,
  "action"      text                     NOT NULL,
  "description" text                     NOT NULL,
  "created_at"  timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "task_activity_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."task_activity"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."task_activity"
  REPLICA IDENTITY FULL;

CREATE TABLE "public"."task_comments" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "task_id"    uuid                     NOT NULL,
  "user_id"    uuid                     NOT NULL,
  "content"    text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "version"    integer                  NOT NULL DEFAULT 1,
  CONSTRAINT "task_comments_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."task_comments"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."task_comments"
  REPLICA IDENTITY FULL;

CREATE TABLE "public"."tasks" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "created_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "user_id"         uuid                     NOT NULL,
  "title"           text                     NOT NULL,
  "description"     text,
  "priority"        text                     NOT NULL DEFAULT 'medium'::text,
  "status"          text                     NOT NULL DEFAULT 'todo'::text,
  "category"        text                     NOT NULL DEFAULT 'personal'::text,
  "due_date"        timestamp with time zone,
  "estimated_hours" numeric(6,2),
  "completed_at"    timestamp with time zone,
  "updated_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "reminder_at"     timestamp with time zone,
  "version"         integer                  NOT NULL DEFAULT 1,
  CONSTRAINT "tasks_category_check" CHECK ((category = ANY (ARRAY['personal'::text, 'work'::text, 'other'::text]))),
  CONSTRAINT "tasks_estimated_hours_check" CHECK (((estimated_hours IS NULL) OR (estimated_hours >= (0)::numeric))),
  CONSTRAINT "tasks_pkey" PRIMARY KEY (id),
  CONSTRAINT "tasks_priority_check" CHECK ((priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text]))),
  CONSTRAINT "tasks_status_check" CHECK ((status = ANY (ARRAY['todo'::text, 'in_progress'::text, 'completed'::text])))
);

ALTER TABLE "public"."tasks"
  ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."tasks"
  REPLICA IDENTITY FULL;

CREATE TABLE "public"."user_profiles" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"    uuid                     NOT NULL,
  "avatar_url" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "user_profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "user_profiles_user_id_key" UNIQUE (user_id)
);

ALTER TABLE "public"."user_profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."user_settings" (
  "user_id"                        text    NOT NULL,
  "theme"                          text    NOT NULL DEFAULT 'light'::text,
  "notifications_enabled"          integer NOT NULL DEFAULT 1,
  "task_reminders_enabled"         integer NOT NULL DEFAULT 1,
  "due_date_notifications_enabled" integer NOT NULL DEFAULT 1,
  "updated_at"                     text    NOT NULL,
  CONSTRAINT "user_settings_pkey" PRIMARY KEY (user_id),
  CONSTRAINT "user_settings_theme_check" CHECK ((theme = ANY (ARRAY['light'::text, 'dark'::text])))
);

ALTER TABLE "public"."user_settings"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.create_task_with_subtasks (
  task_data     jsonb,
  subtasks_data jsonb DEFAULT '[]'::jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO 'public'
  AS $function$
DECLARE
  new_task_id UUID;
  current_user_id UUID;
BEGIN
  -- Get the authenticated user's ID
  current_user_id := auth.uid();

  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'User is not authenticated';
  END IF;

  -- Validate task title
  IF NULLIF(TRIM(task_data->>'title'), '') IS NULL THEN
    RAISE EXCEPTION 'Task title is required';
  END IF;

  -- Validate subtasks input
  IF subtasks_data IS NULL
     OR jsonb_typeof(subtasks_data) <> 'array' THEN
    RAISE EXCEPTION 'Subtasks must be an array';
  END IF;

  -- 1. Insert the main task
  INSERT INTO public.tasks (
    user_id,
    title,
    description,
    priority,
    status,
    category,
    due_date,
    reminder_at,
    estimated_hours
  )
  VALUES (
    current_user_id,
    task_data->>'title',
    task_data->>'description',
    COALESCE(task_data->>'priority', 'medium'),
    COALESCE(task_data->>'status', 'todo'),
    COALESCE(task_data->>'category', 'personal'),
    (task_data->>'due_date')::timestamptz,
    (task_data->>'reminder_at')::timestamptz,
    (task_data->>'estimated_hours')::numeric
  )
  RETURNING id INTO new_task_id;

  -- 2. Insert all subtasks
  INSERT INTO public.subtasks (
    task_id,
    title,
    is_completed
  )
  SELECT
    new_task_id,
    TRIM(item.title),
    false
  FROM jsonb_array_elements_text(subtasks_data) AS item(title)
  WHERE NULLIF(TRIM(item.title), '') IS NOT NULL;

  -- 3. Return the created task ID
  RETURN new_task_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_task_with_subtasks (
  p_title           text,
  p_description     text,
  p_priority        text,
  p_status          text,
  p_category        text,
  p_due_date        timestamp with time zone,
  p_reminder_at     timestamp with time zone,
  p_estimated_hours numeric,
  p_subtasks        text[]
)
  RETURNS public.tasks
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_user_id uuid;
  v_task public.tasks%rowtype;
begin
  -- Get the authenticated user's ID.
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'You must be logged in to create a task.';
  end if;

  -- Validate the task title.
  if p_title is null or btrim(p_title) = '' then
    raise exception 'Task title is required.';
  end if;

  -- Validate task values.
  if p_priority not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Invalid task priority.';
  end if;

  if p_status not in ('todo', 'in_progress', 'completed') then
    raise exception 'Invalid task status.';
  end if;

  if p_category not in ('personal', 'work', 'other') then
    raise exception 'Invalid task category.';
  end if;

  if coalesce(array_length(p_subtasks, 1), 0) > 20 then
    raise exception 'A task cannot have more than 20 subtasks.';
  end if;

  -- 1. Create the main task.
  insert into public.tasks (
    user_id,
    title,
    description,
    priority,
    status,
    category,
    due_date,
    reminder_at,
    estimated_hours
  )
  values (
    v_user_id,
    btrim(p_title),
    p_description,
    p_priority,
    p_status,
    p_category,
    p_due_date,
    p_reminder_at,
    p_estimated_hours
  )
  returning * into v_task;

  -- 2. Create all subtasks for that task.
  insert into public.subtasks (
    task_id,
    title,
    is_completed
  )
  select
    v_task.id,
    btrim(s.title),
    false
  from unnest(coalesce(p_subtasks, '{}'::text[])) as s(title)
  where btrim(s.title) <> '';

  -- Return the created task.
  return v_task;
end;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
BEGIN
  INSERT INTO public.user_profiles (user_id)
  VALUES (NEW.id);

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.increment_record_version()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
    NEW.version := OLD.version + 1;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
  RETURNS event_trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog'
  AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_subtask_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_subtask_with_version (
  p_subtask_id   uuid,
  p_base_version integer,
  p_changes      jsonb
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
DECLARE
    v_subtask public.subtasks%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN jsonb_build_object('status', 'unauthorized');
    END IF;

    IF p_changes IS NULL OR
       (p_changes - ARRAY['title', 'is_completed']) <> '{}'::jsonb THEN
        RAISE EXCEPTION 'Invalid subtask update fields';
    END IF;

    UPDATE public.subtasks AS s
    SET
        title = CASE WHEN p_changes ? 'title'
            THEN p_changes->>'title' ELSE s.title END,

        is_completed = CASE WHEN p_changes ? 'is_completed'
            THEN (p_changes->>'is_completed')::boolean
            ELSE s.is_completed END

    WHERE s.id = p_subtask_id
      AND s.version = p_base_version
      AND EXISTS (
          SELECT 1
          FROM public.tasks AS t
          WHERE t.id = s.task_id
            AND t.user_id = auth.uid()
      )

    RETURNING s.* INTO v_subtask;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'status', 'success',
            'data', to_jsonb(v_subtask),
            'version', v_subtask.version
        );
    END IF;

    SELECT s.* INTO v_subtask
    FROM public.subtasks AS s
    JOIN public.tasks AS t ON t.id = s.task_id
    WHERE s.id = p_subtask_id
      AND t.user_id = auth.uid();

    IF FOUND THEN
        RETURN jsonb_build_object(
            'status', 'conflict',
            'data', to_jsonb(v_subtask),
            'version', v_subtask.version
        );
    END IF;

    RETURN jsonb_build_object('status', 'not_found');
END;
$function$;

REVOKE ALL ON FUNCTION "public"."update_subtask_with_version"(uuid, integer, jsonb) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.update_task_comment_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_task_comment_with_version (
  p_comment_id   uuid,
  p_base_version integer,
  p_changes      jsonb
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
DECLARE
    v_comment public.task_comments%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN jsonb_build_object('status', 'unauthorized');
    END IF;

    IF p_changes IS NULL OR
       (p_changes - ARRAY['content']) <> '{}'::jsonb THEN
        RAISE EXCEPTION 'Invalid comment update fields';
    END IF;

    UPDATE public.task_comments AS c
    SET
        content = CASE WHEN p_changes ? 'content'
            THEN p_changes->>'content' ELSE c.content END

    WHERE c.id = p_comment_id
      AND c.version = p_base_version
      AND EXISTS (
          SELECT 1
          FROM public.tasks AS t
          WHERE t.id = c.task_id
            AND t.user_id = auth.uid()
      )

    RETURNING c.* INTO v_comment;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'status', 'success',
            'data', to_jsonb(v_comment),
            'version', v_comment.version
        );
    END IF;

    SELECT c.* INTO v_comment
    FROM public.task_comments AS c
    JOIN public.tasks AS t ON t.id = c.task_id
    WHERE c.id = p_comment_id
      AND t.user_id = auth.uid();

    IF FOUND THEN
        RETURN jsonb_build_object(
            'status', 'conflict',
            'data', to_jsonb(v_comment),
            'version', v_comment.version
        );
    END IF;

    RETURN jsonb_build_object('status', 'not_found');
END;
$function$;

REVOKE ALL ON FUNCTION "public"."update_task_comment_with_version"(uuid, integer, jsonb) FROM PUBLIC, "anon";

CREATE OR REPLACE FUNCTION public.update_task_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_task_with_subtasks (
  p_task_id         uuid,
  p_title           text,
  p_description     text,
  p_priority        text,
  p_status          text,
  p_category        text,
  p_due_date        timestamp with time zone,
  p_reminder_at     timestamp with time zone,
  p_estimated_hours numeric,
  p_subtasks        jsonb
)
  RETURNS public.tasks
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_user_id uuid;
  v_task public.tasks%rowtype;
  v_subtask jsonb;
  v_subtask_id uuid;
begin
  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'You must be logged in.';
  end if;

  if p_title is null or btrim(p_title) = '' then
    raise exception 'Task title is required.';
  end if;

  if p_priority not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Invalid priority.';
  end if;

  if p_status not in ('todo', 'in_progress', 'completed') then
    raise exception 'Invalid status.';
  end if;

  if p_category not in ('personal', 'work', 'other') then
    raise exception 'Invalid category.';
  end if;

  if jsonb_typeof(coalesce(p_subtasks, '[]'::jsonb)) <> 'array' then
    raise exception 'Subtasks must be an array.';
  end if;

  if jsonb_array_length(coalesce(p_subtasks, '[]'::jsonb)) > 20 then
    raise exception 'A task cannot have more than 20 subtasks.';
  end if;

  -- Confirm that this task belongs to the logged-in user.
  select *
  into v_task
  from public.tasks
  where id = p_task_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Task not found or access denied.';
  end if;

  -- Existing subtask IDs must belong to this task.
  for v_subtask in
    select value
    from jsonb_array_elements(coalesce(p_subtasks, '[]'::jsonb))
  loop
    if v_subtask ? 'id' and nullif(v_subtask->>'id', '') is not null then
      v_subtask_id := (v_subtask->>'id')::uuid;

      if not exists (
        select 1
        from public.subtasks
        where id = v_subtask_id
          and task_id = p_task_id
      ) then
        raise exception 'Invalid subtask ID.';
      end if;
    end if;
  end loop;

  -- Update the main task.
  update public.tasks
  set
    title = btrim(p_title),
    description = p_description,
    priority = p_priority,
    status = p_status,
    category = p_category,
    due_date = p_due_date,
    reminder_at = p_reminder_at,
    estimated_hours = p_estimated_hours,
    updated_at = now(),
    completed_at = case
      when p_status = 'completed'
        then coalesce(completed_at, now())
      else null
    end
  where id = p_task_id
  returning * into v_task;

  -- Delete subtasks removed from the form.
  delete from public.subtasks existing
  where existing.task_id = p_task_id
    and not exists (
      select 1
      from jsonb_array_elements(coalesce(p_subtasks, '[]'::jsonb)) item
      where item->>'id' = existing.id::text
    );

  -- Update existing subtasks and insert new ones.
  for v_subtask in
    select value
    from jsonb_array_elements(coalesce(p_subtasks, '[]'::jsonb))
  loop
    if nullif(btrim(v_subtask->>'title'), '') is null then
      raise exception 'Subtask title cannot be empty.';
    end if;

    if v_subtask ? 'id' and nullif(v_subtask->>'id', '') is not null then
      v_subtask_id := (v_subtask->>'id')::uuid;

      update public.subtasks
      set
        title = btrim(v_subtask->>'title'),
        is_completed = coalesce(
          (v_subtask->>'is_completed')::boolean,
          false
        )
      where id = v_subtask_id
        and task_id = p_task_id;
    else
      insert into public.subtasks (
        task_id,
        title,
        is_completed
      )
      values (
        p_task_id,
        btrim(v_subtask->>'title'),
        coalesce(
          (v_subtask->>'is_completed')::boolean,
          false
        )
      );
    end if;
  end loop;

  return v_task;
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_task_with_version (
  p_task_id      uuid,
  p_base_version integer,
  p_changes      jsonb
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
DECLARE
    v_task public.tasks%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RETURN jsonb_build_object('status', 'unauthorized');
    END IF;

    IF p_changes IS NULL OR
       (p_changes - ARRAY[
           'title', 'description', 'priority', 'status',
           'category', 'due_date', 'reminder_at',
           'estimated_hours', 'completed_at'
       ]) <> '{}'::jsonb THEN
        RAISE EXCEPTION 'Invalid task update fields';
    END IF;

    UPDATE public.tasks AS t
    SET
        title = CASE WHEN p_changes ? 'title'
            THEN p_changes->>'title' ELSE t.title END,

        description = CASE WHEN p_changes ? 'description'
            THEN p_changes->>'description' ELSE t.description END,

        priority = CASE WHEN p_changes ? 'priority'
            THEN p_changes->>'priority' ELSE t.priority END,

        status = CASE WHEN p_changes ? 'status'
            THEN p_changes->>'status' ELSE t.status END,

        category = CASE WHEN p_changes ? 'category'
            THEN p_changes->>'category' ELSE t.category END,

        due_date = CASE WHEN p_changes ? 'due_date'
            THEN (p_changes->>'due_date')::timestamptz
            ELSE t.due_date END,

        reminder_at = CASE WHEN p_changes ? 'reminder_at'
            THEN (p_changes->>'reminder_at')::timestamptz
            ELSE t.reminder_at END,

        estimated_hours = CASE WHEN p_changes ? 'estimated_hours'
            THEN (p_changes->>'estimated_hours')::numeric
            ELSE t.estimated_hours END,

        completed_at = CASE WHEN p_changes ? 'completed_at'
            THEN (p_changes->>'completed_at')::timestamptz
            ELSE t.completed_at END

    WHERE t.id = p_task_id
      AND t.version = p_base_version
      AND t.user_id = auth.uid()

    RETURNING t.* INTO v_task;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'status', 'success',
            'data', to_jsonb(v_task),
            'version', v_task.version
        );
    END IF;

    SELECT t.* INTO v_task
    FROM public.tasks AS t
    WHERE t.id = p_task_id
      AND t.user_id = auth.uid();

    IF FOUND THEN
        RETURN jsonb_build_object(
            'status', 'conflict',
            'data', to_jsonb(v_task),
            'version', v_task.version
        );
    END IF;

    RETURN jsonb_build_object('status', 'not_found');
END;
$function$;

REVOKE ALL ON FUNCTION "public"."update_task_with_version"(uuid, integer, jsonb) FROM PUBLIC, "anon";

ALTER TABLE "public"."task_activity"
  ADD CONSTRAINT "task_activity_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."task_comments"
  ADD CONSTRAINT "task_comments_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."subtasks"
  ADD CONSTRAINT "subtasks_task_id_fkey" FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;

ALTER TABLE "public"."task_activity"
  ADD CONSTRAINT "task_activity_task_id_fkey" FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;

ALTER TABLE "public"."task_comments"
  ADD CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE CASCADE;

ALTER TABLE "public"."tasks"
  ADD CONSTRAINT "tasks_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."user_profiles"
  ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX idx_task_activity_created_at ON public.task_activity USING btree (created_at DESC);

CREATE INDEX idx_task_activity_task_id ON public.task_activity USING btree (task_id);

CREATE INDEX tasks_due_date_idx ON public.tasks USING btree (due_date);

CREATE INDEX tasks_user_id_idx ON public.tasks USING btree (user_id);

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER set_subtask_updated_at
  BEFORE UPDATE ON public.subtasks
  FOR EACH ROW
  EXECUTE FUNCTION public.update_subtask_updated_at();

CREATE TRIGGER subtasks_version_trigger
  BEFORE UPDATE ON public.subtasks
  FOR EACH ROW
  EXECUTE FUNCTION public.increment_record_version();

CREATE TRIGGER set_task_comment_updated_at
  BEFORE UPDATE ON public.task_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_task_comment_updated_at();

CREATE TRIGGER task_comments_version_trigger
  BEFORE UPDATE ON public.task_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.increment_record_version();

CREATE TRIGGER set_task_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.update_task_updated_at();

CREATE TRIGGER tasks_version_trigger
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.increment_record_version();

CREATE POLICY "Users can delete their task subtasks" ON "public"."subtasks"
  FOR DELETE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = subtasks.task_id) AND (tasks.user_id = auth.uid())))));

CREATE POLICY "Users can insert their task subtasks" ON "public"."subtasks"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = subtasks.task_id) AND (tasks.user_id = auth.uid())))));

CREATE POLICY "Users can update their task subtasks" ON "public"."subtasks"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = subtasks.task_id) AND (tasks.user_id = auth.uid())))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = subtasks.task_id) AND (tasks.user_id = auth.uid())))));

CREATE POLICY "Users can view their task subtasks" ON "public"."subtasks"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = subtasks.task_id) AND (tasks.user_id = auth.uid())))));

CREATE POLICY "Users can add activity to their tasks" ON "public"."task_activity"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = task_activity.task_id) AND (tasks.user_id = auth.uid()))))));

CREATE POLICY "Users can view their task activity" ON "public"."task_activity"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = auth.uid()));

CREATE POLICY "Users can add comments to their tasks" ON "public"."task_comments"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = task_comments.task_id) AND (tasks.user_id = auth.uid()))))));

CREATE POLICY "Users can delete their own comments" ON "public"."task_comments"
  FOR DELETE
  TO "authenticated"
  USING (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = task_comments.task_id) AND (tasks.user_id = auth.uid()))))));

CREATE POLICY "Users can update their own comments" ON "public"."task_comments"
  FOR UPDATE
  TO "authenticated"
  USING (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = task_comments.task_id) AND (tasks.user_id = auth.uid()))))))
  WITH CHECK (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = task_comments.task_id) AND (tasks.user_id = auth.uid()))))));

CREATE POLICY "Users can view comments on their tasks" ON "public"."task_comments"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.tasks
  WHERE ((tasks.id = task_comments.task_id) AND (tasks.user_id = auth.uid())))));

CREATE POLICY "Users can delete own tasks" ON "public"."tasks"
  FOR DELETE
  TO "authenticated"
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can insert own tasks" ON "public"."tasks"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update own tasks" ON "public"."tasks"
  FOR UPDATE
  TO "authenticated"
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can view own tasks" ON "public"."tasks"
  FOR SELECT
  TO "authenticated"
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can insert own profile" ON "public"."user_profiles"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can update own profile" ON "public"."user_profiles"
  FOR UPDATE
  TO "authenticated"
  USING ((auth.uid() = user_id))
  WITH CHECK ((auth.uid() = user_id));

CREATE POLICY "Users can view own profile" ON "public"."user_profiles"
  FOR SELECT
  TO "authenticated"
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can upload their own avatars" ON "storage"."objects"
  FOR INSERT
  TO "authenticated"
  WITH CHECK (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

CREATE EVENT TRIGGER "ensure_rls"
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION "public"."rls_auto_enable"();

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."subtasks";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."task_activity";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."task_comments";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."tasks";

GRANT EXECUTE ON FUNCTION "public"."create_task_with_subtasks"(jsonb, jsonb) TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."create_task_with_subtasks"(jsonb, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."create_task_with_subtasks"(jsonb, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."create_task_with_subtasks"(jsonb, jsonb) TO "service_role";

GRANT EXECUTE
  ON FUNCTION "public"."create_task_with_subtasks"(text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, text[])
  TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."create_task_with_subtasks"(text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, text[]) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."create_task_with_subtasks"(text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, text[]) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."create_task_with_subtasks"(text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, text[]) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."increment_record_version"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."increment_record_version"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."increment_record_version"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."increment_record_version"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_subtask_updated_at"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."update_subtask_updated_at"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_subtask_updated_at"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_subtask_updated_at"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_subtask_with_version"(uuid, integer, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."update_subtask_with_version"(uuid, integer, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_subtask_with_version"(uuid, integer, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_subtask_with_version"(uuid, integer, jsonb) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_task_comment_updated_at"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."update_task_comment_updated_at"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_comment_updated_at"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_comment_updated_at"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_task_comment_with_version"(uuid, integer, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."update_task_comment_with_version"(uuid, integer, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_comment_with_version"(uuid, integer, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_comment_with_version"(uuid, integer, jsonb) TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_task_updated_at"() TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."update_task_updated_at"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_updated_at"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_updated_at"() TO "service_role";

GRANT EXECUTE
  ON FUNCTION "public"."update_task_with_subtasks"(uuid, text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, jsonb)
  TO PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION "public"."update_task_with_subtasks"(uuid, text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_with_subtasks"(uuid, text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, jsonb) TO "postgres";

GRANT EXECUTE
  ON FUNCTION "public"."update_task_with_subtasks"(uuid, text, text, text, text, text, timestamp WITH time zone, timestamp WITH time zone, numeric, jsonb)
  TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."update_task_with_version"(uuid, integer, jsonb) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."update_task_with_version"(uuid, integer, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_with_version"(uuid, integer, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_task_with_version"(uuid, integer, jsonb) TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."subtasks" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."subtasks" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."subtasks" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."subtasks" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."task_activity" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."task_activity" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."task_activity" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."task_activity" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."task_comments" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."task_comments" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."task_comments" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."task_comments" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tasks" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."tasks" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tasks" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."tasks" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."user_profiles" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."user_profiles" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."user_profiles" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."user_profiles" TO "service_role";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."user_settings" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."user_settings" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."user_settings" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."user_settings" TO "service_role";

