-- Separate sensitive export authority. No role is granted this permission implicitly.
INSERT INTO permissions(id, code, description, critical)
VALUES ('05b9e440-60fa-4e8b-972d-44f3f680608a', 'budget.export.self', 'Export own private budget tracking report', true)
ON CONFLICT(code) DO NOTHING;
