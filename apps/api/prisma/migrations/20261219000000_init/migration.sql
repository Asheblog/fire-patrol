-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "RoleCode" AS ENUM ('SUPER_ADMIN', 'FACTORY_ADMIN', 'INSPECTOR', 'RECTIFIER', 'AUDITOR');

-- CreateEnum
CREATE TYPE "EquipmentStatus" AS ENUM ('NORMAL', 'ABNORMAL', 'NEAR_EXPIRY', 'EXPIRED', 'SCRAPPED');

-- CreateEnum
CREATE TYPE "InspectionResult" AS ENUM ('NORMAL', 'ABNORMAL');

-- CreateEnum
CREATE TYPE "InspectionTaskStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE', 'SKIPPED');

-- CreateEnum
CREATE TYPE "InspectionSource" AS ENUM ('MINIPROGRAM', 'H5', 'WEB_MANUAL');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'PENDING_AUDIT', 'CLOSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "IssueSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "IssueSource" AS ENUM ('MINIPROGRAM', 'H5', 'WEB_MANUAL', 'PUBLIC_REPORT');

-- CreateEnum
CREATE TYPE "ChecklistInputType" AS ENUM ('PASS_FAIL', 'NUMBER');

-- CreateEnum
CREATE TYPE "OAuthProvider" AS ENUM ('WECHAT_MP', 'WECOM', 'DINGTALK', 'FEISHU');

-- CreateEnum
CREATE TYPE "AuditLevel" AS ENUM ('DEBUG', 'INFO', 'WARN', 'ERROR');

-- CreateTable
CREATE TABLE "tenants" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_branding" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "brand_name" TEXT NOT NULL DEFAULT 'FirePatrol',
    "brand_subtitle" TEXT NOT NULL DEFAULT '消防巡检中枢',
    "brand_short_name" TEXT NOT NULL DEFAULT '示例科技',
    "custom_domain" TEXT,
    "copyright_text" TEXT NOT NULL DEFAULT '© FirePatrol 消防安全管理平台',
    "logo_dark_url" TEXT,
    "logo_light_url" TEXT,
    "favicon_url" TEXT,
    "primary_color" TEXT NOT NULL DEFAULT '#2563EB',
    "seal_image_url" TEXT,
    "label_footer_text" TEXT NOT NULL DEFAULT '微信扫码直达小程序点检 · 浏览器扫码打开 H5 点检',
    "show_company_logo_on_label" BOOLEAN NOT NULL DEFAULT true,
    "enable_pdf_cover_seal" BOOLEAN NOT NULL DEFAULT true,
    "hide_powered_by" BOOLEAN NOT NULL DEFAULT false,
    "enable_login_hero_banner" BOOLEAN NOT NULL DEFAULT false,
    "support_hotline" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "tenant_branding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "factories" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL DEFAULT 1,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "contact_name" TEXT,
    "contact_phone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "factories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "locations" (
    "id" SERIAL NOT NULL,
    "factory_id" INTEGER NOT NULL,
    "parent_id" INTEGER,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'AREA',
    "floorplan_x" DOUBLE PRECISION,
    "floorplan_y" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER NOT NULL DEFAULT 1,
    "username" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "primary_role" "RoleCode" NOT NULL DEFAULT 'INSPECTOR',
    "default_factory_id" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_factories" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "factory_id" INTEGER NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_factories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_oauth_bindings" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "provider" "OAuthProvider" NOT NULL DEFAULT 'WECHAT_MP',
    "openid" TEXT NOT NULL,
    "unionid" TEXT,
    "phone" TEXT,
    "bound_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_oauth_bindings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" SERIAL NOT NULL,
    "code" "RoleCode" NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "level" INTEGER NOT NULL DEFAULT 1,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" SERIAL NOT NULL,
    "role_id" INTEGER NOT NULL,
    "permission_id" INTEGER NOT NULL,
    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "role_id" INTEGER NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipment_types" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT '灭火器',
    "default_shelf_life_years" INTEGER NOT NULL DEFAULT 10,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "equipment_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklist_templates" (
    "id" SERIAL NOT NULL,
    "type_id" INTEGER NOT NULL,
    "item_name" TEXT NOT NULL,
    "input_type" "ChecklistInputType" NOT NULL DEFAULT 'PASS_FAIL',
    "unit" TEXT,
    "min_value" DOUBLE PRECISION,
    "max_value" DOUBLE PRECISION,
    "sort_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "checklist_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipments" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "qr_token" TEXT NOT NULL,
    "nfc_uid" TEXT,
    "name" TEXT NOT NULL,
    "type_id" INTEGER NOT NULL,
    "factory_id" INTEGER NOT NULL,
    "location_id" INTEGER,
    "location_text" TEXT NOT NULL,
    "specifications" TEXT,
    "production_date" TIMESTAMP(3) NOT NULL,
    "expiry_date" TIMESTAMP(3) NOT NULL,
    "next_hydrotest_date" TIMESTAMP(3),
    "status" "EquipmentStatus" NOT NULL DEFAULT 'NORMAL',
    "last_inspected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "equipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspection_plans" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "factory_id" INTEGER,
    "cycle_type" TEXT NOT NULL,
    "schedule_text" TEXT NOT NULL,
    "assignee_id" INTEGER,
    "notify_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_run_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "inspection_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspection_tasks" (
    "id" SERIAL NOT NULL,
    "plan_id" INTEGER NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "factory_id" INTEGER NOT NULL,
    "assignee_id" INTEGER,
    "status" "InspectionTaskStatus" NOT NULL DEFAULT 'PENDING',
    "due_at" TIMESTAMP(3) NOT NULL,
    "completed_at" TIMESTAMP(3),
    "period_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inspection_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspection_logs" (
    "id" SERIAL NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "task_id" INTEGER,
    "inspector_id" INTEGER,
    "overall_result" "InspectionResult" NOT NULL DEFAULT 'NORMAL',
    "inspection_image_urls" JSONB NOT NULL DEFAULT '[]',
    "checklist_results" JSONB NOT NULL,
    "description" TEXT,
    "source" "InspectionSource" NOT NULL DEFAULT 'H5',
    "geo_meta" JSONB,
    "fraud_flags" JSONB,
    "client_submission_id" TEXT,
    "inspection_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inspection_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issues" (
    "id" SERIAL NOT NULL,
    "ticket_no" TEXT NOT NULL,
    "equipment_id" INTEGER NOT NULL,
    "inspection_id" INTEGER,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "IssueSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "IssueStatus" NOT NULL DEFAULT 'PENDING',
    "source" "IssueSource" NOT NULL DEFAULT 'H5',
    "issue_photos" JSONB NOT NULL DEFAULT '[]',
    "fixed_photos" JSONB NOT NULL DEFAULT '[]',
    "reporter_name" TEXT,
    "reporter_phone" TEXT,
    "reporter_id" INTEGER,
    "handler_id" INTEGER,
    "handled_at" TIMESTAMP(3),
    "solution" TEXT,
    "auditor_id" INTEGER,
    "audited_at" TIMESTAMP(3),
    "audit_note" TEXT,
    "sla_due_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "issue_activities" (
    "id" SERIAL NOT NULL,
    "issue_id" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "operator_id" INTEGER,
    "operator_name" TEXT,
    "from_status" TEXT,
    "to_status" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "issue_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "channel" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "payload" JSONB,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "factory_id" INTEGER,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resource_id" TEXT,
    "details" JSONB,
    "ip_address" TEXT,
    "level" "AuditLevel" NOT NULL DEFAULT 'INFO',
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT,
    "description" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");
CREATE UNIQUE INDEX "tenant_branding_tenant_id_key" ON "tenant_branding"("tenant_id");
CREATE UNIQUE INDEX "factories_code_key" ON "factories"("code");
CREATE INDEX "factories_tenant_id_is_active_idx" ON "factories"("tenant_id", "is_active");
CREATE UNIQUE INDEX "locations_factory_id_code_key" ON "locations"("factory_id", "code");
CREATE INDEX "locations_factory_id_parent_id_idx" ON "locations"("factory_id", "parent_id");
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE INDEX "users_tenant_id_primary_role_is_active_idx" ON "users"("tenant_id", "primary_role", "is_active");
CREATE UNIQUE INDEX "user_factories_user_id_factory_id_key" ON "user_factories"("user_id", "factory_id");
CREATE INDEX "user_factories_factory_id_user_id_idx" ON "user_factories"("factory_id", "user_id");
CREATE UNIQUE INDEX "user_oauth_bindings_provider_openid_key" ON "user_oauth_bindings"("provider", "openid");
CREATE INDEX "user_oauth_bindings_user_id_provider_idx" ON "user_oauth_bindings"("user_id", "provider");
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");
CREATE INDEX "permissions_module_idx" ON "permissions"("module");
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");
CREATE INDEX "user_roles_user_id_idx" ON "user_roles"("user_id");
CREATE UNIQUE INDEX "equipment_types_code_key" ON "equipment_types"("code");
CREATE UNIQUE INDEX "equipment_types_name_key" ON "equipment_types"("name");
CREATE UNIQUE INDEX "checklist_templates_type_id_sort_order_key" ON "checklist_templates"("type_id", "sort_order");
CREATE INDEX "checklist_templates_type_id_is_active_idx" ON "checklist_templates"("type_id", "is_active");
CREATE UNIQUE INDEX "equipments_code_key" ON "equipments"("code");
CREATE UNIQUE INDEX "equipments_qr_token_key" ON "equipments"("qr_token");
CREATE UNIQUE INDEX "equipments_nfc_uid_key" ON "equipments"("nfc_uid");
CREATE INDEX "equipments_factory_id_status_idx" ON "equipments"("factory_id", "status");
CREATE INDEX "equipments_expiry_date_idx" ON "equipments"("expiry_date");
CREATE INDEX "equipments_location_id_idx" ON "equipments"("location_id");
CREATE INDEX "equipments_code_trgm_idx" ON "equipments" USING GIN ("code" gin_trgm_ops);
CREATE INDEX "equipments_name_trgm_idx" ON "equipments" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "equipments_location_text_trgm_idx" ON "equipments" USING GIN ("location_text" gin_trgm_ops);
CREATE INDEX "inspection_plans_is_active_cycle_type_idx" ON "inspection_plans"("is_active", "cycle_type");
CREATE UNIQUE INDEX "inspection_tasks_plan_id_equipment_id_period_key_key" ON "inspection_tasks"("plan_id", "equipment_id", "period_key");
CREATE INDEX "inspection_tasks_factory_id_status_due_at_idx" ON "inspection_tasks"("factory_id", "status", "due_at");
CREATE INDEX "inspection_tasks_assignee_id_status_idx" ON "inspection_tasks"("assignee_id", "status");
CREATE UNIQUE INDEX "inspection_logs_client_submission_id_key" ON "inspection_logs"("client_submission_id");
CREATE INDEX "inspection_logs_inspection_time_idx" ON "inspection_logs"("inspection_time");
CREATE INDEX "inspection_logs_equipment_id_inspection_time_idx" ON "inspection_logs"("equipment_id", "inspection_time");
CREATE INDEX "inspection_logs_overall_result_inspection_time_idx" ON "inspection_logs"("overall_result", "inspection_time");
CREATE UNIQUE INDEX "issues_ticket_no_key" ON "issues"("ticket_no");
CREATE UNIQUE INDEX "issues_inspection_id_key" ON "issues"("inspection_id");
CREATE INDEX "issues_status_sla_due_at_idx" ON "issues"("status", "sla_due_at");
CREATE INDEX "issues_equipment_id_idx" ON "issues"("equipment_id");
CREATE INDEX "issues_created_at_idx" ON "issues"("created_at");
CREATE INDEX "issue_activities_issue_id_created_at_idx" ON "issue_activities"("issue_id", "created_at");
CREATE INDEX "notification_logs_channel_created_at_idx" ON "notification_logs"("channel", "created_at");
CREATE INDEX "audit_logs_factory_id_timestamp_idx" ON "audit_logs"("factory_id", "timestamp");
CREATE INDEX "audit_logs_user_id_timestamp_idx" ON "audit_logs"("user_id", "timestamp");
CREATE INDEX "audit_logs_resource_timestamp_idx" ON "audit_logs"("resource", "timestamp");
CREATE UNIQUE INDEX "system_settings_key_key" ON "system_settings"("key");

-- AddForeignKey
ALTER TABLE "tenant_branding" ADD CONSTRAINT "tenant_branding_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "factories" ADD CONSTRAINT "factories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "locations" ADD CONSTRAINT "locations_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_factories" ADD CONSTRAINT "user_factories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_factories" ADD CONSTRAINT "user_factories_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_oauth_bindings" ADD CONSTRAINT "user_oauth_bindings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checklist_templates" ADD CONSTRAINT "checklist_templates_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "equipment_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "equipments" ADD CONSTRAINT "equipments_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "equipment_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "equipments" ADD CONSTRAINT "equipments_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "equipments" ADD CONSTRAINT "equipments_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inspection_plans" ADD CONSTRAINT "inspection_plans_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inspection_tasks" ADD CONSTRAINT "inspection_tasks_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "inspection_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inspection_tasks" ADD CONSTRAINT "inspection_tasks_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inspection_tasks" ADD CONSTRAINT "inspection_tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inspection_logs" ADD CONSTRAINT "inspection_logs_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inspection_logs" ADD CONSTRAINT "inspection_logs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "inspection_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "inspection_logs" ADD CONSTRAINT "inspection_logs_inspector_id_fkey" FOREIGN KEY ("inspector_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "issues" ADD CONSTRAINT "issues_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "issues" ADD CONSTRAINT "issues_inspection_id_fkey" FOREIGN KEY ("inspection_id") REFERENCES "inspection_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "issues" ADD CONSTRAINT "issues_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "issues" ADD CONSTRAINT "issues_handler_id_fkey" FOREIGN KEY ("handler_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "issues" ADD CONSTRAINT "issues_auditor_id_fkey" FOREIGN KEY ("auditor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "issue_activities" ADD CONSTRAINT "issue_activities_issue_id_fkey" FOREIGN KEY ("issue_id") REFERENCES "issues"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_factory_id_fkey" FOREIGN KEY ("factory_id") REFERENCES "factories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
