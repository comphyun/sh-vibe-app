
import xml.etree.ElementTree as ET
import json

def create_corp_list_json():
    """
    Parses corp.xml to extract corporation names and codes,
    and saves them into a JSON file.
    """
    try:
        tree = ET.parse('corp.xml')
        root = tree.getroot()
        
        corp_list = []
        for item in root.findall('./list'):
            corp_name = item.findtext('corp_name')
            corp_code = item.findtext('corp_code')
            
            if corp_name and corp_code:
                corp_list.append({
                    'corp_name': corp_name,
                    'corp_code': corp_code
                })
        
        with open('data/corp_codes.json', 'w', encoding='utf-8') as f:
            json.dump(corp_list, f, ensure_ascii=False, indent=4)
            
        print(f"Successfully created data/corp_codes.json with {len(corp_list)} entries.")

    except FileNotFoundError:
        print("Error: corp.xml not found.")
    except ET.ParseError:
        print("Error: Failed to parse corp.xml.")

if __name__ == "__main__":
    create_corp_list_json()
