# NutriScan AI

**Personal Diet & Product Assistant**

NutriScan AI is a mobile application project for tracking nutrition,
calculating calories and macronutrients for food portions, and keeping
a food and water diary.

The repository contains a working mobile prototype and academic
materials prepared for the Requirements Engineering course.

## Project Goal

To develop an application that helps users track their nutrition
and make food choices based on their personal goals and dietary
restrictions.

## Current Status

The project is under active development.

The current prototype includes working navigation, local data
storage, and a complete flow from finding a test product to adding
a portion to the food diary.

Authentication and barcode scanning are demonstrations.
A backend, real product database, and AI features are not connected yet.

## Implemented Features

- Demonstration login screen with required-field and email-format validation.
- Navigation between Home, Scanner, Diary, Profile, and Settings.
- Search by name or test code using three local sample products:
  apple, natural yogurt, and oatmeal.
- Product details with portion weight input.
- Automatic calculation of calories, protein, fat, and carbohydrates
  for the selected portion.
- Food diary with daily calorie and macronutrient totals.
- Water tracking with 250 ml and 500 ml buttons and an undo action.
- Profile form with name, age, weight, nutrition goal, and dietary
  restriction notes.
- Local persistence of diary entries, water records, and profile data.
- Demonstration barcode-scanning flow that opens a sample product.
- Loading, error, retry, empty-list, and offline interface states.
- Reusable button, input, and product-card components.

## Planned Features

- Real user registration and authentication.
- Barcode recognition using the device camera.
- Integration with a real food product database.
- Personalized calorie and macronutrient targets.
- Ingredient and allergen analysis.
- AI-powered recommendations.
- Favorite products.
- Adding products that are missing from the database.
- Backend integration and data synchronization.

Selecting a nutrition goal currently saves the preference only.
Allergy and dietary restriction notes are stored but are not yet
used to check products automatically.

## Technology Stack

| Technology | Purpose |
| --- | --- |
| React Native | Mobile user interface |
| TypeScript | Application code and type checking |
| Expo | Development and project tooling |
| Expo Go | Testing the prototype on a physical phone |
| Expo Router | Screen navigation |
| React Context | Shared food diary state |
| AsyncStorage | Local data persistence |
| NetInfo | Network status monitoring |
| Prettier | Code formatting |
| Git and GitHub | Version control and project hosting |

## Repository Structure

The mobile application is located in `mobile-app`.
Academic documents and laboratory materials are stored separately
in the repository.

| Application path | Responsibility |
| --- | --- |
| `mobile-app/src/app` | Screens and navigation layouts |
| `mobile-app/src/app/(tabs)` | Home, Scanner, Diary, and Profile tabs |
| `mobile-app/src/components` | Reusable interface components |
| `mobile-app/src/context` | Shared diary state and calculations |
| `mobile-app/src/services` | Food diary storage service |
| `mobile-app/src/data` | Local sample products |
| `mobile-app/src/constants` | Shared constants |
| `mobile-app/assets` | Application assets |

Profile and water persistence are currently implemented within
their respective screen components.

## Running the Application

### Requirements

- Node.js and npm compatible with the project dependencies.
- Expo Go compatible with the project's Expo SDK.
- A computer and phone connected to the same Wi-Fi network
  for local device testing.

### Installation

Clone the repository and open the mobile application folder:

    git clone https://github.com/ako-turman/nutriscan-ai.git
    cd nutriscan-ai/mobile-app
    npm ci

Start the development server:

    npx expo start --go

Scan the QR code with the phone camera and open the project
in Expo Go.

On Windows PowerShell, use `npm.cmd` or `npx.cmd` if script
execution settings prevent running `npm` or `npx`.

To clear the development cache when troubleshooting:

    npx expo start --clear --go

## Demo Walkthrough

1. Open the login screen.
2. Continue without signing in, or use fictional credentials
   with a valid email format.
3. Open product search and search for an apple.
4. Open the product and enter a portion weight of 150 g.
5. Check that the portion contains 78 kcal.
6. Add it to the diary.
7. Check the diary and updated daily totals on Home.
8. Add water and save a sample profile.

Each test product has predefined nutritional values per 100 g.
Portion values are calculated using:

    Portion value = Value per 100 g × Portion weight in grams / 100

Daily totals are the sum of diary entries for the current day
according to the device's local time.

## Local Storage and Environment

Diary entries, water records, and profile data are stored locally
on the device. They are not synchronized between devices.

The `.env.example` file documents an optional public environment
label. That setting is not currently used by the application.
No `.env` file is required to run the current prototype.

Do not commit passwords, private API keys, or real personal data.
Values prefixed with `EXPO_PUBLIC_` must be treated as public.

## Code Formatting

Run these commands from the `mobile-app` folder.

Format the source code and configuration:

    npx prettier --write src package.json .prettierrc.json

Check formatting:

    npx prettier --check src package.json .prettierrc.json

## Academic Materials

The repository also contains Requirements Engineering coursework,
including problem-domain analysis, requirements, User Stories,
Acceptance Criteria, and system models.

These materials document the design and development of NutriScan AI.

## Current Limitations

- Login does not verify accounts on a server.
- Product search uses local demonstration data.
- The scanner screen does not access the camera or recognize barcodes.
- AI recommendations and automated allergen checks are not implemented.
- Data storage is local to the device or browser environment.

## Author

**Akbota Turman**

Software Engineering Student
