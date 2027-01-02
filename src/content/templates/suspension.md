---
id: suspension
subject: 'Solicitud de suspensión del tratamiento de mis datos personales'
default_request: 'Solicito que suspendan el tratamiento de mis datos personales.'
request_options:
  - label: 'Mis datos están mal y los están revisando'
    request: 'Solicito que suspendan el tratamiento de mis datos personales porque impugno su exactitud, mientras la verifican. Solicito también que dejen constancia de mi inconformidad en su base de datos.'
  - label: 'Los usan de forma ilegal, pero no quiero que los borren'
    request: 'Solicito que suspendan el tratamiento de mis datos personales porque es ilícito. Me opongo a que los supriman y pido que, en su lugar, limiten su uso.'
  - label: 'Ya no los necesitan, pero yo sí para un reclamo o juicio'
    request: 'Solicito que suspendan el tratamiento de mis datos personales porque ya no los necesitan para sus fines, pero yo los necesito para formular, ejercer o defender reclamaciones.'
  - label: 'Me opuse a que los usen y aún no lo resuelven'
    request: 'Solicito que suspendan el tratamiento de mis datos personales porque me opuse a él, mientras verifican si sus motivos legítimos prevalecen sobre los míos.'
status: draft
reviewed_by: null
reviewed_at: null
---

{{#city}}{{city}}, {{/city}}{{date}}

Señores
{{company_name}}
Presente.

Yo, {{full_name}}, con cédula o pasaporte n.º {{id_number}}, en ejercicio del derecho a la suspensión del tratamiento reconocido en el artículo 19 de la Ley Orgánica de Protección de Datos Personales (LOPDP), presento la siguiente solicitud:

{{request}}
{{#data_description}}

Datos a los que se refiere la solicitud: {{data_description}}
{{/data_description}}

Recibiré notificaciones en: {{notification_address}}

Adjunto copia de mi documento de identidad.

Atentamente,

{{signature}}
{{full_name}}
{{id_number}}
