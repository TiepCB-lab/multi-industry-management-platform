ALTER TABLE employee_profiles ADD COLUMN user_id UUID REFERENCES users(id);
CREATE UNIQUE INDEX employee_profiles_user_id_unique ON employee_profiles(user_id) WHERE user_id IS NOT NULL;
